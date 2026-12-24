// Phaser makes every texture with the linear filter, then sets the game's nearest filter by
// uploading the texture a second time. The filter is a parameter of the texture, so it is set
// here on the texture as it is.

/** The parts of Phaser's WebGLTextureWrapper this module uses. */
interface GlTexture {
  magFilter: number;
  minFilter: number;
  readonly webGLTexture: WebGLTexture | null;
}

/** The parts of Phaser's WebGLRenderer this module uses. */
export interface FilterRenderer<T extends GlTexture> {
  readonly gl: {
    isContextLost(): boolean;
    readonly LINEAR: number;
    readonly NEAREST: number;
    readonly TEXTURE_2D: number;
    readonly TEXTURE_MAG_FILTER: number;
    readonly TEXTURE_MIN_FILTER: number;
    texParameteri(target: number, name: number, value: number): void;
  };
  readonly glTextureUnits: {
    bind(texture: T, unit: number): void;
    readonly units: readonly (T | null | undefined)[];
  };
  setTextureFilter(texture: T, filter: number): unknown;
}

const patched = new WeakSet<object>();

/** Makes the renderer set a live texture's filter (0 linear, 1 nearest) without an upload. */
export function filterWithoutUpload<T extends GlTexture>(renderer: FilterRenderer<T>): void {
  if (patched.has(renderer)) {
    return;
  }
  patched.add(renderer);
  const upload = renderer.setTextureFilter.bind(renderer);
  renderer.setTextureFilter = (texture, filter) => {
    const { gl, glTextureUnits } = renderer;
    if (gl.isContextLost() || !texture.webGLTexture) {
      return upload(texture, filter);
    }
    const mode = filter === 0 ? gl.LINEAR : gl.NEAREST;
    const previous = glTextureUnits.units[0];
    glTextureUnits.bind(texture, 0);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mode);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mode);
    // A later upload, or a restored context, reads the filter from here.
    texture.minFilter = mode;
    texture.magFilter = mode;
    if (previous) {
      glTextureUnits.bind(previous, 0);
    }
    return renderer;
  };
}
