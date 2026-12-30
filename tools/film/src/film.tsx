// The whole film: scenes one after the other, transitions between them and texts that stay longer than one scene.
import React from 'react';
import {AbsoluteFill, Img, Sequence, staticFile, useCurrentFrame} from 'remotion';
import {TransitionSeries, linearTiming} from '@remotion/transitions';
import {Fonts, Scene, Timeline, TimelineProvider} from './base';
import {SCENES} from './scenes';
import {Text} from './texts';
import {presentationOf} from './transitions';

const OneScene = ({s}: {s: Scene}) => {
  const Drawing = SCENES[s.type];
  if (!Drawing) throw new Error(`Unknown scene ${s.type}`);
  return (
    <AbsoluteFill>
      <Drawing s={s} />
      {s.texts.map((t, i) => (
        <Sequence key={i} from={t.at} durationInFrames={t.n} layout="none">
          <Text t={t} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

/** Fine grain over a film in the style "film". */
const Grain = () => {
  const f = useCurrentFrame();
  return (
    <Img
      src={staticFile(`grain${Math.floor(f / 2) % 4}.png`)}
      style={{position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', mixBlendMode: 'overlay', opacity: 0.28}}
    />
  );
};

export const Film: React.FC<{timeline: Timeline}> = ({timeline}) => (
  <TimelineProvider value={timeline}>
    <AbsoluteFill style={{background: '#000'}}>
      <Fonts timeline={timeline}>
        <TransitionSeries>
          {timeline.scenes.flatMap((s, i) => {
            const scene = (
              <TransitionSeries.Sequence key={`scene${i}`} durationInFrames={s.n}>
                <OneScene s={s} />
              </TransitionSeries.Sequence>
            );
            return s.transition?.n
              ? [
                  <TransitionSeries.Transition
                    key={`transition${i}`}
                    presentation={presentationOf(s.transition)}
                    timing={linearTiming({durationInFrames: s.transition.n})}
                  />,
                  scene,
                ]
              : [scene];
          })}
        </TransitionSeries>
        {timeline.layers.map((t, i) => (
          <Sequence key={i} from={t.at} durationInFrames={t.n} layout="none">
            <Text t={t} />
          </Sequence>
        ))}
        {timeline.style === 'film' ? <Grain /> : null}
      </Fonts>
    </AbsoluteFill>
  </TimelineProvider>
);
