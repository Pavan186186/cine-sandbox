import React, { forwardRef, useMemo } from 'react';
import { Effect } from 'postprocessing';

const FALSE_COLOR_FRAG = /* glsl */ `
  void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
    // True Rec.709 luminance (IRE 0.0 -> 1.0)
    float luma = dot(inputColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    vec3 col = vec3(luma);

    if (luma < 0.06) {
      col = vec3(0.45, 0.05, 0.75); // Crushed blacks (Purple)
    } else if (luma < 0.16) {
      col = vec3(0.08, 0.25, 0.85); // Deep shadows (Blue)
    } else if (luma >= 0.40 && luma <= 0.48) {
      col = vec3(0.12, 0.78, 0.28); // 18% Middle Gray (Green)
    } else if (luma >= 0.52 && luma <= 0.59) {
      col = vec3(0.95, 0.48, 0.65); // Skin Tone (Pink)
    } else if (luma >= 0.76 && luma <= 0.88) {
      col = vec3(0.96, 0.85, 0.12); // Near Clip (Yellow)
    } else if (luma > 0.93) {
      col = vec3(0.95, 0.12, 0.12); // Clipped Highlights (Red)
    }

    outputColor = vec4(col, inputColor.a);
  }
`;

class FalseColorEffectImpl extends Effect {
  constructor() {
    super('FalseColorEffect', FALSE_COLOR_FRAG);
  }
}

export const FalseColorEffect = forwardRef<Effect>((_, ref) => {
  const effect = useMemo(() => new FalseColorEffectImpl(), []);
  return <primitive ref={ref} object={effect} dispose={null} />;
});

FalseColorEffect.displayName = 'FalseColorEffect';
