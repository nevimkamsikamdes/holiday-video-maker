import React from 'react';
import {Composition, registerRoot} from 'remotion';
import type {Timeline} from './base';
import {Film} from './film';

registerRoot(() => (
  <Composition
    id="film"
    component={Film}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={30}
    defaultProps={{timeline: null as unknown as Timeline}}
    calculateMetadata={({props: {timeline}}) => ({width: timeline.width, height: timeline.height, fps: timeline.fps, durationInFrames: timeline.length})}
  />
));
