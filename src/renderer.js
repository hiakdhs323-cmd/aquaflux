const VERTEX_SHADER = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p * 0.5;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uHeight;
uniform vec2 uResolution;
uniform vec2 uGridSize;
uniform float uTime;
uniform float uIntensity;
uniform float uReflection;
uniform float uCaustics;
uniform vec3 uDeepColor;
uniform vec3 uLightColor;

float heightAt(vec2 p) {
  vec2 pixel = clamp(p, vec2(0.0), vec2(0.999999)) * (uGridSize - 1.0);
  ivec2 base = ivec2(floor(pixel));
  ivec2 limit = ivec2(uGridSize) - ivec2(1);
  vec2 f = fract(pixel);
  float a = texelFetch(uHeight, clamp(base, ivec2(0), limit), 0).r;
  float b = texelFetch(uHeight, clamp(base + ivec2(1, 0), ivec2(0), limit), 0).r;
  float c = texelFetch(uHeight, clamp(base + ivec2(0, 1), ivec2(0), limit), 0).r;
  float d = texelFetch(uHeight, clamp(base + ivec2(1, 1), ivec2(0), limit), 0).r;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  float h = heightAt(uv);
  vec2 texel = 1.0 / uGridSize;
  float hx1 = heightAt(uv + vec2(texel.x, 0.0));
  float hx0 = heightAt(uv - vec2(texel.x, 0.0));
  float hy1 = heightAt(uv + vec2(0.0, texel.y));
  float hy0 = heightAt(uv - vec2(0.0, texel.y));
  vec2 slope = vec2(hx1 - hx0, hy1 - hy0);
  vec3 normal = normalize(vec3(-slope * 3.8, 1.0));

  vec2 world = (uv - 0.5) * vec2(uResolution.x / uResolution.y, 1.0) * 6.4;
  vec2 distorted = world + slope * 1.15 + vec2(h * 0.20, -h * 0.14);
  float flowA = sin(distorted.x * 2.4 + sin(distorted.y * 2.8 + uTime * 0.22));
  float flowB = cos(distorted.y * 3.1 - distorted.x * 1.15 + uTime * 0.13);
  float floorPattern = flowA * flowB;
  float causticLines = sin(distorted.x * 8.4 + sin(distorted.y * 6.2 + uTime * 0.18) * 1.7)
                     * sin(distorted.y * 7.8 - cos(distorted.x * 5.1 - uTime * 0.12) * 1.5);
  float caustic = pow(max(0.0, causticLines * 0.5 + 0.5), 12.0);
  caustic = smoothstep(0.35, 0.94, caustic) * uCaustics;

  float depth = smoothstep(0.02, 0.98, uv.y);
  vec3 shallow = mix(vec3(0.012, 0.21, 0.22), vec3(0.025, 0.33, 0.31), floorPattern * 0.18 + 0.5);
  vec3 deep = uDeepColor;
  vec3 water = mix(shallow, deep, 0.34 + depth * 0.48);
  water += uLightColor * caustic * (0.22 + 0.45 * uIntensity);
  water += vec3(0.008, 0.035, 0.042) * (floorPattern * 0.5 + 0.5);

  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 lightDir = normalize(vec3(-0.36, 0.68, 0.92));
  vec3 halfDir = normalize(lightDir + viewDir);
  float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 4.0);
  float specular = pow(max(dot(normal, halfDir), 0.0), 76.0) * uReflection;
  float broadHighlight = pow(max(dot(normal, halfDir), 0.0), 13.0) * 0.10 * uReflection;
  float shimmer = pow(max(0.0, sin((world.x + world.y * 0.7) * 18.0 + floorPattern * 4.0 + uTime * 0.38)), 18.0);
  float micro = hash21(floor(uv * uResolution * 0.33) + floor(uTime * 2.0));
  float glint = shimmer * smoothstep(0.55, 0.96, micro) * uReflection;

  vec3 reflectionColor = mix(vec3(0.02, 0.16, 0.20), vec3(0.46, 0.91, 0.80), 0.35 + 0.45 * (1.0 - uv.y));
  water = mix(water, reflectionColor, fresnel * 0.36 * uReflection);
  water += vec3(0.58, 0.92, 0.82) * (specular * 1.15 + broadHighlight + glint * 0.18);

  float rippleRidge = sin(h * 24.0 + length(slope) * 8.0);
  water += vec3(0.10, 0.33, 0.29) * smoothstep(0.84, 1.0, rippleRidge) * 0.035 * uIntensity;

  float vignette = 1.0 - smoothstep(0.48, 0.93, length((uv - 0.5) * vec2(uResolution.x / uResolution.y, 1.0)));
  water *= 0.82 + vignette * 0.18;
  float topLight = exp(-length((uv - vec2(0.20, 0.08)) * vec2(1.0, 1.45)) * 3.5);
  water += vec3(0.08, 0.17, 0.15) * topLight * 0.18;
  water = pow(max(water, 0.0), vec3(0.92));
  outColor = vec4(water, 1.0);
}`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('WebGL shader allocation failed.');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) || 'Unknown shader compilation error.';
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function createProgram(gl) {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (!program) throw new Error('WebGL program allocation failed.');
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program) || 'Unknown shader linking error.';
    gl.deleteProgram(program);
    throw new Error(message);
  }
  return program;
}

const PALETTES = {
  lagoon: { deep: [0.008, 0.105, 0.145], light: [0.10, 0.48, 0.42] },
  ocean: { deep: [0.006, 0.045, 0.105], light: [0.07, 0.30, 0.50] },
  spring: { deep: [0.012, 0.16, 0.16], light: [0.25, 0.60, 0.46] },
};

export class WaterRenderer {
  constructor(canvas, field) {
    this.canvas = canvas;
    this.field = field;
    this.gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!this.gl) throw new Error('WebGL 2 is not available in this browser.');

    const gl = this.gl;
    this.program = createProgram(gl);
    this.texture = gl.createTexture();
    if (!this.texture) throw new Error('WebGL texture allocation failed.');
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.uniform1i(gl.getUniformLocation(this.program, 'uHeight'), 0);
    this.uniforms = {
      resolution: gl.getUniformLocation(this.program, 'uResolution'),
      gridSize: gl.getUniformLocation(this.program, 'uGridSize'),
      time: gl.getUniformLocation(this.program, 'uTime'),
      intensity: gl.getUniformLocation(this.program, 'uIntensity'),
      reflection: gl.getUniformLocation(this.program, 'uReflection'),
      caustics: gl.getUniformLocation(this.program, 'uCaustics'),
      deep: gl.getUniformLocation(this.program, 'uDeepColor'),
      light: gl.getUniformLocation(this.program, 'uLightColor'),
    };
    this.settings = { reflection: 1, caustics: 1, intensity: 1, palette: 'lagoon' };
    this.resize();
    this.uploadField();
  }

  setSettings(next) {
    this.settings = { ...this.settings, ...next };
  }

  resize() {
    const gl = this.gl;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(2, Math.round(rect.width * dpr));
    const height = Math.max(2, Math.round(rect.height * dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
  }

  uploadField() {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(
      gl.TEXTURE_2D, 0, gl.R32F, this.field.width, this.field.rows, 0,
      gl.RED, gl.FLOAT, this.field.height,
    );
  }

  render(timeSeconds) {
    const gl = this.gl;
    const palette = PALETTES[this.settings.palette] || PALETTES.lagoon;
    this.resize();
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.field.width, this.field.rows, gl.RED, gl.FLOAT, this.field.height);
    gl.uniform2f(this.uniforms.resolution, this.canvas.width, this.canvas.height);
    gl.uniform2f(this.uniforms.gridSize, this.field.width, this.field.rows);
    gl.uniform1f(this.uniforms.time, timeSeconds);
    gl.uniform1f(this.uniforms.intensity, this.settings.intensity);
    gl.uniform1f(this.uniforms.reflection, this.settings.reflection);
    gl.uniform1f(this.uniforms.caustics, this.settings.caustics);
    gl.uniform3fv(this.uniforms.deep, palette.deep);
    gl.uniform3fv(this.uniforms.light, palette.light);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    this.gl.deleteTexture(this.texture);
    this.gl.deleteProgram(this.program);
  }
}

export class FallbackRenderer {
  constructor(sourceCanvas, field) {
    this.sourceCanvas = sourceCanvas;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'fallback-water-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.canvas.style.cssText = 'position:absolute;inset:0;z-index:0;width:100%;height:100%;pointer-events:none;';
    sourceCanvas.parentElement.insertBefore(this.canvas, sourceCanvas.nextSibling);
    sourceCanvas.style.visibility = 'hidden';
    this.field = field;
    this.ctx = this.canvas.getContext('2d');
    this.width = 480;
    this.height = 300;
    this.image = this.ctx.createImageData(this.width, this.height);
    this.buffer = document.createElement('canvas');
    this.buffer.width = this.width;
    this.buffer.height = this.height;
    this.bufferContext = this.buffer.getContext('2d');
    this.settings = { palette: 'lagoon', reflection: 1, caustics: 1, intensity: 1 };
    this.resize();
  }
  setSettings(next) { this.settings = { ...this.settings, ...next }; }
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.max(2, Math.round(rect.width * dpr));
    this.canvas.height = Math.max(2, Math.round(rect.height * dpr));
  }
  render(timeSeconds) {
    const image = this.image;
    const data = image.data;
    const palette = PALETTES[this.settings.palette] || PALETTES.lagoon;
    for (let y = 0; y < this.height; y += 1) {
      const gy = (y / this.height) * this.field.rows;
      for (let x = 0; x < this.width; x += 1) {
        const gx = (x / this.width) * this.field.width;
        const i = (y * this.width + x) * 4;
        const h = this.field.heightAt(gx, gy);
        const ripple = Math.min(1, Math.abs(h) * 0.7);
        const wave = Math.sin(x * .035 + Math.sin(y * .026 + timeSeconds * .3)) * Math.cos(y * .031 - timeSeconds * .2);
        const c = 0.5 + wave * 0.13 + ripple * 0.35;
        data[i] = Math.round((palette.deep[0] * 255 + c * palette.light[0] * 165) * 1.2);
        data[i + 1] = Math.round((palette.deep[1] * 255 + c * palette.light[1] * 150) * 1.1);
        data[i + 2] = Math.round((palette.deep[2] * 255 + c * palette.light[2] * 150) * 1.1);
        data[i + 3] = 255;
      }
    }
    this.bufferContext.putImageData(image, 0, 0);
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.drawImage(this.buffer, 0, 0, this.canvas.width, this.canvas.height);
  }

  dispose() {
    this.canvas.remove();
    this.sourceCanvas.style.visibility = '';
  }
}
