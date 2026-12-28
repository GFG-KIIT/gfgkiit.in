// Casts the demo portraits into public/avatars. All of them: node scripts/avatars.mjs
// Some of them, or a preview: node scripts/avatars.mjs ishita-mohanty,kabir-oberoi --size 1024 --spp 64 --out /tmp/look
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { people } from "./avatars/people.mjs";
import { shader } from "./avatars/shader.mjs";

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const size = Number(opt("size", 512));
const spp = Number(opt("spp", 96));
const out = opt("out", "public/avatars");
const names = args[0] && !args[0].startsWith("--") ? args[0].split(",") : Object.keys(people);

mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chromium", args: ["--use-angle=gl-egl", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
page.on("console", (m) => console.log(m.text()));

for (const name of names) {
  const start = Date.now();
  const data = await page.evaluate(async ({ frag, size, spp }) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const gl = canvas.getContext("webgl2", { preserveDrawingBuffer: true });
    gl.getExtension("EXT_color_buffer_float");
    const program = (fs) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, "#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}"], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + "\n" + src.split("\n").map((l, i) => `${i + 1} ${l}`).join("\n").slice(0, 0));
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      return p;
    };
    const trace = program(frag);
    const show = program(`#version 300 es
      precision highp float;uniform sampler2D t;uniform float n;out vec4 o;
      void main(){ivec2 p=ivec2(gl_FragCoord.xy),m=textureSize(t,0)-1;vec4 c=texelFetch(t,p,0)/n;
      if(c.a>.999){vec4 s=vec4(0);for(int y=-7;y<8;y++)for(int x=-7;x<8;x++){vec4 k=texelFetch(t,clamp(p+ivec2(x,y),ivec2(0),m),0)/n;s+=vec4(k.rgb,1)*step(.999,k.a)*exp(-float(x*x+y*y)/18.);}c=s/s.w;}
      else{vec4 s=vec4(0);for(int y=-3;y<4;y++)for(int x=-3;x<4;x++){vec3 k=texelFetch(t,clamp(p+ivec2(x,y),ivec2(0),m),0).rgb/n;vec3 e=(k-c.rgb)/(.02+.09*c.g);s+=vec4(k,1)*exp(-dot(e,e)-float(x*x+y*y)/6.);}c=s/s.w;}
      vec3 l=max(c.rgb,0.);o=vec4(mix(l*12.92,1.055*pow(l,vec3(1./2.4))-.055,step(.0031308,l)),1);}`);
    const targets = [0, 1].map(() => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, size, size);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { t, f };
    });
    gl.viewport(0, 0, size, size);
    gl.useProgram(trace);
    gl.uniform2f(gl.getUniformLocation(trace, "uRes"), size, size);
    const uN = gl.getUniformLocation(trace, "uN");
    gl.enable(gl.SCISSOR_TEST);
    const tile = 128; // small bites, so a shared GPU never stalls
    for (let n = 0; n < spp; n++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets[(n + 1) % 2].f);
      gl.bindTexture(gl.TEXTURE_2D, targets[n % 2].t);
      gl.uniform1f(uN, n);
      for (let y = 0; y < size; y += tile) for (let x = 0; x < size; x += tile) { gl.scissor(x, y, tile, tile); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush(); }
      if (n % 4 === 3) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, new Float32Array(4));
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, targets[spp % 2].t);
    gl.useProgram(show);
    gl.uniform1f(gl.getUniformLocation(show, "n"), spp);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const url = canvas.toDataURL("image/webp", 0.88);
    gl.getExtension("WEBGL_lose_context").loseContext();
    return url;
  }, { frag: shader(people[name]), size, spp });
  const file = Buffer.from(data.split(",")[1], "base64");
  writeFileSync(`${out}/${name}.webp`, file);
  console.log(`${name} ${(file.length / 1024).toFixed(0)} KB ${((Date.now() - start) / 1000).toFixed(1)}s`);
}
await browser.close();
