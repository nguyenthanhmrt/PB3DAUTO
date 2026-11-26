import { describe, expect, it } from 'vitest';
import {
  createArchitecturalTexturePack,
  createOfficeFloorTexture,
} from '../architecturalTextures';

describe('architecturalTextures', () => {
  it('creates and disposes dark and light PBR texture packs without throwing', () => {
    const darkPack = createArchitecturalTexturePack(false);
    expect(darkPack.facadeMap).toBeDefined();
    expect(darkPack.facadeRoughness).toBeDefined();
    expect(darkPack.facadeEmissive).toBeDefined();
    expect(darkPack.plazaMap).toBeDefined();
    expect(darkPack.plazaBump).toBeDefined();
    expect(darkPack.concreteMap).toBeDefined();
    expect(darkPack.asphaltMap).toBeDefined();
    expect(darkPack.lawnMap).toBeDefined();
    expect(darkPack.waterBump).toBeDefined();
    expect(darkPack.duskSkyMap).toBeDefined();
    expect(() => darkPack.dispose()).not.toThrow();

    const lightPack = createArchitecturalTexturePack(true);
    expect(lightPack.facadeMap).toBeDefined();
    expect(() => lightPack.dispose()).not.toThrow();
  });

  it('creates and disposes office floor terrazzo texture safely', () => {
    const darkFloor = createOfficeFloorTexture(false);
    const lightFloor = createOfficeFloorTexture(true);
    expect(darkFloor).toBeDefined();
    expect(lightFloor).toBeDefined();
    expect(() => {
      darkFloor.dispose();
      lightFloor.dispose();
    }).not.toThrow();
  });
});
