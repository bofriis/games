const fs = require('fs');
const assert = require('assert/strict');
const { chromium } = require('/Users/bofriis/.npm/_npx/88950a7d37a5e205/node_modules/playwright');
const html = fs.readFileSync('/Users/bofriis/Dropbox/workspace/games/space-openai-6.0-astra-ultra.html', 'utf8');
const literal = name => html.match(new RegExp(`const ${name} = \x60([\\s\\S]*?)\x60;`))[1];
const expand = name => literal(name).replace('${eclipseGLSL}', literal('eclipseGLSL')).replace('${ringOpticsGLSL}', literal('ringOpticsGLSL'));

(async () => {
  const browser = await chromium.launch({ headless:true, args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader'] });
  try {
    const page = await browser.newPage();
    const result = await page.evaluate(sources => {
      function run(fragment, ring) {
        const gl = new OffscreenCanvas(1, 1).getContext('webgl2');
        const compile = (type, source) => {
          const shader = gl.createShader(type);
          gl.shaderSource(shader, source); gl.compileShader(shader);
          if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
          return shader;
        };
        const vertex = `#version 300 es
          out vec3 vWorld; out vec3 vNormal; out vec3 vLocal; out vec2 vUv;
          out vec3 vOffsetKm; out float vRadius;
          void main() {
            vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
            gl_Position = vec4(p * 2.0 - 1.0, 0, 1);
            vWorld=vec3(0); vNormal=vec3(0,0,1); vLocal=vec3(0,0,1); vUv=vec2(.5);
            vOffsetKm=vec3(2,0,0); vRadius=(2.0-1.2)/(2.5-1.2);
          }`;
        const program = gl.createProgram();
        gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
        gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
        gl.useProgram(program);
        const loc = name => gl.getUniformLocation(program, name);
        const scalar = (name, value) => gl.uniform1f(loc(name), value);
        const vec3 = (name, value) => gl.uniform3fv(loc(name), value);
        scalar('uSunRadiusKm',10); scalar('uSecondaryRadiusKm',10); scalar('uBodyRadiusKm',1);
        vec3('uCamera',[0,0,10]); vec3('uColorA',[.3,.3,.3]); vec3('uColorB',[.3,.3,.3]); vec3('uColorC',[.3,.3,.3]);
        gl.uniform1i(loc('uKind'),1); gl.uniform1i(loc('uRingKind'),ring?1:0);
        gl.uniform2fv(loc('uRingRadii'),[1.2,2.5]); vec3('uRingNormal',[0,1,0]);
        vec3('uColor',[.5,.5,.5]); scalar('uOpacity',1);
        function sample(sun, secondary, luminosity) {
          vec3('uSunPhysicalKm',sun); vec3('uSecondaryPhysicalKm',secondary); scalar('uSecondaryLuminosity',luminosity);
          gl.drawArrays(gl.TRIANGLES,0,3);
          const pixel = new Uint8Array(4); gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
          return Array.from(pixel);
        }
        return {
          unlit:sample([0,0,-1000],[0,0,1000],0),
          secondFront:sample([0,0,-1000],[0,0,1000],1),
          secondFar:sample([0,0,-1000],[0,0,10000],1),
          primaryFront:sample([0,0,1000],[0,0,1000],0),
          bothFront:sample([0,0,1000],[0,0,1000],1),
          secondClose:sample([0,0,-1000],[0,0,10],1),
          glError:gl.getError()
        };
      }
      return { body:run(sources.body,false), ring:run(sources.ring,true) };
    }, { body:expand('bodyFS'), ring:expand('ringFS') });
    for (const [name, test] of Object.entries(result)) {
      assert.equal(test.glError,0,`${name}: no GL errors`);
      assert(test.secondFront[0]>test.unlit[0]+30,`${name}: opposite-side stellar illumination`);
      assert(test.secondFar[0]<test.secondFront[0]-30,`${name}: inverse-square distance changes light`);
      assert(Math.abs(test.bothFront[0]-test.primaryFront[0])<=1,`${name}: bounded exposure for coincident directions`);
      assert(test.secondClose[0]<245,`${name}: close star does not clip white`);
      assert(test.secondClose[0]>test.secondFront[0],`${name}: close star dominates exposed hemisphere`);
      console.log(`PASS actual ${name} GLSL second-source tests ${JSON.stringify(test)}`);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
