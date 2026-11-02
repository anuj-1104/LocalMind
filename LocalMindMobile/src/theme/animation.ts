/** LocalMind Design System — Animation constants & easings. */
import {Easing} from 'react-native';

export const animation = {
  duration: {
    instant: 0,
    fast: 150,
    normal: 250,
    slow: 350,
    entrance: 450,
  },
  easing: {
    standard: Easing.bezier(0.4, 0.0, 0.2, 1.0),
    decelerate: Easing.bezier(0.0, 0.0, 0.2, 1.0),
    accelerate: Easing.bezier(0.4, 0.0, 1.0, 1.0),
    spring: Easing.out(Easing.back(1.4)),
  },
} as const;

export type AnimationDuration = keyof typeof animation.duration;
export type AnimationEasing = keyof typeof animation.easing;
