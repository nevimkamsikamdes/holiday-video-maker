// A filter that Remotion puts on every frame of a video. The shader gets the picture as `u` and numbers as uniforms.
import {createEffect} from 'remotion';
import {createProgram, createTexture} from './gl';

type Numbers = Record<string, number>;
type State = {gl: WebGL2RenderingContext; program: WebGLProgram; square: WebGLVertexArrayObject; texture: WebGLTexture};

export const createFilter = (name: string, fragment: string) =>
  createEffect<Numbers, State>({
    type: `holiday.${name}`,
    label: `${name}()`,
    documentationLink: null,
    backend: 'webgl2',
    schema: {} as never,
    validateParams: () => undefined,
    calculateKey: (numbers) => `${name}-${Object.values(numbers).join('-')}`,
    setup: (target) => {
      const gl = target.getContext('webgl2', {premultipliedAlpha: true, preserveDrawingBuffer: true}) as WebGL2RenderingContext;
      const {program, square} = createProgram(gl, fragment);
      return {gl, program, square, texture: createTexture(gl)};
    },
    apply: ({source, state: {gl, program, square, texture}, params, width, height, flipSourceY}) => {
      gl.viewport(0, 0, width, height);
      gl.useProgram(program);
      gl.bindVertexArray(square);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flipSourceY);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source as TexImageSource);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.uniform1i(gl.getUniformLocation(program, 'u'), 0);
      for (const [key, value] of Object.entries({...params, ratio: width / height})) gl.uniform1f(gl.getUniformLocation(program, key), value);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    cleanup: ({gl, program, texture}) => {
      gl.deleteProgram(program);
      gl.deleteTexture(texture);
    },
  });
