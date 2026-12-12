import * as T from './three.module.min.js'
// Render the optics across the scene and gloves together. The recording marks
// are drawn separately in sensor space, after the image hits the lens.
const vertexShader = `varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`
const finish = `
varying vec2 vUv;
uniform sampler2D raw,scatter;
uniform highp sampler2D sceneZ;
uniform float focal;
uniform float t,exposure,stability,action;
uniform vec2 pixel,shape,smear;
float noise(vec2 q){
  vec3 p=fract(vec3(q.xyx)*vec3(.1031,.103,.0973));
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}
// The foreground occupies the first 24 percent of the depth range.
// Reconstruct the actual distance before measuring local crevice shadows.
float readZ(vec2 uv){
  float z=texture2D(sceneZ,uv).r;
  return z<.24?.012/(1.-z*(.9976/.24)):.05/(1.-(z-.24)*(.99975/.76));
}
float valley(float d,float base,float r){
  float delta=base-d;
  return smoothstep(r*.048,r*.57,delta)*(1.-smoothstep(r*.7,r*2.55,abs(delta)));
}
float crevices(vec2 uv,float angle){
  float z=readZ(uv);
  if(z>36.)return 1.;
  vec2 v=vec2(cos(angle),sin(angle));
  float occ=0.;
  // Opposed samples reject flat surfaces even when viewed at an oblique angle.
  for(int i=0;i<6;i++){
    float scale=.13+.87*float(i)/5.;
    float r=scale*clamp(.058*z,.023,.51);
    vec2 s=v*pixel*clamp(focal*r/z,1.6,27.);
    float a=readZ(uv-s),b=readZ(uv+s);
    occ+=valley(a,z,r)*smoothstep(-.38,.03,(z-b)/r)+valley(b,z,r)*smoothstep(-.38,.03,(z-a)/r);
    v=mat2(.362,.932,-.932,.362)*v;
  }
  return 1.-min(.61,occ*.137);
}
vec3 sampleLight(vec2 q){return texture2D(raw,q).rgb;}
void main(){
  vec2 ndc=vUv*2.-1.;
  vec2 a=ndc*shape;
  float rr=dot(a,a);
  vec2 q=.5+.5*ndc*mix(.816+.134*rr+.05*rr*rr,1.,stability);
  q.x+=smear.x*ndc.y*.48;
  vec2 fringe=ndc*rr*pixel*1.35*(1.-.84*stability);
  float n=noise(gl_FragCoord.xy+vec2(floor(t*60.)*17.74,floor(t*60.)*8.1))-.5;
  float ao=crevices(q,noise(gl_FragCoord.xy)*3.1416);
  vec3 x=sampleLight(q);
  vec3 rgb=vec3(sampleLight(q+fringe).r,x.g,sampleLight(q-fringe).b);
  vec3 motion=sampleLight(q+smear*(.65+n*.22))+sampleLight(q-smear*(.65-n*.22));
  rgb=rgb*.63+.185*motion;
  rgb*=mix(ao,1.,smoothstep(.19,.55,max(rgb.r,max(rgb.g,rgb.b))));
  vec3 light=texture2D(scatter,q).rgb;
  vec3 glow=texture2D(scatter,q+vec2(.023,0.)).rgb+texture2D(scatter,q-vec2(.023,0.)).rgb;
  rgb+=light*.32+glow*.076;
  float luma=dot(rgb,vec3(.25,.64,.11));
  rgb=mix(vec3(luma),rgb,.685+min(.20,luma*.57));
  rgb*=vec3(.964,1.,1.02)*exposure;
  // Optical falloff, soft shoulder, blue-green shadows and neutral white point.
  rgb*=1.-.47*smoothstep(.18,1.19,rr);
  rgb=rgb*(1.77*rgb+.60)/(rgb*(1.68*rgb+1.08)+.466);
  rgb=pow(max(rgb,vec3(.00002)),vec3(.53));
  rgb+=vec3(.009,.013,.016);
  // Thin dust and thawed frost on the outer edge, locked to the lens.
  vec2 grid=a*9.;
  vec2 bucket=floor(grid);
  float m=noise(bucket+41.);
  vec2 spot=fract(grid)-vec2(.19+.61*m,.18+.6*noise(bucket-42.));
  float r=length(spot*vec2(1.,.77))*(6.5+12.*m);
  float dirt=(1.-smoothstep(.16,1.18,r))*(.067+length(light)*.35)*step(.6,m)*smoothstep(.20,.88,rr);
  rgb+=dirt*(.36+spot.y*7.);
  float grain=(.023+.021*(1.-smoothstep(.01,.16,luma)))*n;
  rgb+=grain+vec3(.36,-.12,-.29)*grain*.28;
  rgb+=.006*(noise(vec2(floor(gl_FragCoord.y),floor(t*28.)))-.5);
  rgb*=1.-.75*smoothstep(.9,1.015,rr);
  gl_FragColor=vec4(rgb,1.);
}`
const blur = `
varying vec2 vUv;
uniform sampler2D base;
uniform vec2 stepUV;
uniform bool bright;
vec3 tap(float i){
  vec3 s=texture2D(base,vUv+stepUV*i).rgb;
  if(bright)s*=smoothstep(.20,.93,max(max(s.r,s.g),s.b));
  return s;
}
void main(){
  vec3 s=tap(0.)*.227+ (tap(1.3846)+tap(-1.3846))*.3162 + (tap(3.2308)+tap(-3.2308))*.0703;
  gl_FragColor=vec4(s,1.);
}`
export function optics(r, device) {
  const capture = new T.WebGLRenderTarget(32, 32, {
    colorSpace: T.SRGBColorSpace,
    samples: device ? 0 : Math.min(2, r.capabilities.maxSamples),
    stencilBuffer: false,
  })
  capture.depthTexture = new T.DepthTexture(32, 32, T.UnsignedIntType)
  const b1 = new T.WebGLRenderTarget(32, 32, { depthBuffer: false }),
    b2 = b1.clone()
  function pass(fragmentShader, values) {
    const uniforms = {}
    for (const [k, v] of Object.entries(values)) uniforms[k] = { value: v }
    const mat = new T.ShaderMaterial({
      uniforms,
      fragmentShader,
      vertexShader,
      depthTest: false,
      depthWrite: false,
    })
    return { uniforms, mat }
  }
  const fx = pass(
    device
      ? finish
          .replace('i<6', 'i<3')
          .replace('float(i)/5.', 'float(i)/2.')
          .replace('occ*.137', 'occ*.24')
      : finish,
    {
      raw: capture.texture,
      sceneZ: capture.depthTexture,
      focal: 500,
      scatter: b2.texture,
      t: 0,
      exposure: 1,
      stability: 0,
      action: 0,
      pixel: new T.Vector2(),
      shape: new T.Vector2(),
      smear: new T.Vector2(),
    },
  )
  const light = pass(blur, {
    base: capture.texture,
    stepUV: new T.Vector2(),
    bright: true,
  })
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), fx.mat),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  quad.frustumCulled = false
  function draw(mat, target) {
    quad.material = mat
    r.setRenderTarget(target)
    r.render(quad, cam)
  }
  let meter = 1,
    width = 0,
    height = 0
  return {
    begin({ W, H }) {
      if (W !== width || H !== height) {
        width = W
        height = H
        capture.setSize(W, H)
        b1.setSize(Math.ceil(W / 4), Math.ceil(H / 4))
        b2.setSize(b1.width, b1.height)
      }
      r.setRenderTarget(capture)
    },
    end(frame) {
      const { W, H, time, turn, tilt, kick, velocity, zoom, stabilized, dt } =
        frame
      const u = light.uniforms
      u.stepUV.value.set(1.38 / b1.width, 0)
      u.bright.value = true
      u.base.value = capture.texture
      draw(light.mat, b1)
      u.stepUV.value.set(0, 1.38 / b1.height)
      u.bright.value = false
      u.base.value = b1.texture
      draw(light.mat, b2)
      const o = fx.uniforms
      o.t.value = time
      o.focal.value = frame.F
      o.pixel.value.set(1 / W, 1 / H)
      const d = Math.hypot(W, H)
      o.shape.value.set(W / d, H / d)
      const steady = stabilized ? 0.8 : 0.32 * zoom
      const goal =
        0.92 -
        0.21 * kick -
        0.33 * frame.danger -
        0.18 * frame.pulse +
        0.043 * Math.sin(time * 1.61)
      meter +=
        (goal - meter) *
        (1 - Math.exp(-Math.min(0.08, dt) * (meter > goal ? 15 : 3)))
      o.exposure.value = meter
      o.stability.value = steady
      o.smear.value
        .set(
          turn * 0.005,
          tilt * -0.004 +
            0.00085 * velocity * Math.sin(frame.bob * 2) +
            kick * 0.002,
        )
        .multiplyScalar(1 - steady)
      draw(fx.mat, null)
    },
  }
}
