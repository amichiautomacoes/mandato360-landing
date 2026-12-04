import { relativeIndex } from "./gallery-navigation";

export const COVERFLOW_TIMING: KeyframeAnimationOptions = {
  duration: 700,
  easing: "cubic-bezier(0.22, 0.75, 0.16, 1)",
  fill: "both",
};
export const HIDDEN_MASK = "inset(0% 42% 0% 42%)";

function transform(x: number, z: number, rotation: number, scale: number) {
  return `translate(-50%, -50%) translate3d(${x}px, 0px, ${z}px) rotateY(${rotation}deg) scale(${scale})`;
}

export function hiddenPose() {
  return { transform: transform(0, -260, 0, 0.78), opacity: 0 };
}

export function coverflowPose(side: number, width: number) {
  if (Math.abs(side) > 1) return hiddenPose();
  return {
    transform: transform(side * width * 0.39, side ? -100 : 0, side * -14, side ? 0.88 : 1),
    opacity: side ? 0.48 : 1,
  };
}

export function coverflowMask(side: number) {
  return side > 0 ? "inset(0% 0% 0% 55%)" : side < 0 ? "inset(0% 55% 0% 0%)" : "inset(0% 0% 0% 0%)";
}

export function slideFrames(index: number, from: number, to: number, total: number, width: number, direction: number) {
  const before = total === 2 ? (index === from ? 0 : direction) : relativeIndex(index, from, total);
  const after = total === 2 ? (index === to ? 0 : -direction) : relativeIndex(index, to, total);
  let middle: Keyframe;
  let clip: string;
  if (index === to) {
    middle = { transform: transform(direction * width * 0.12, -25, direction * -4, 0.96), opacity: 0.9 };
    clip = direction > 0 ? "inset(0% 0% 0% 25%)" : "inset(0% 25% 0% 0%)";
  } else if (index === from) {
    middle = { transform: transform(-direction * width * 0.25, -65, direction * 10, 0.93), opacity: 0.74 };
    clip = direction > 0 ? "inset(0% 28% 0% 0%)" : "inset(0% 0% 0% 28%)";
  } else {
    middle = { ...hiddenPose(), opacity: Math.abs(before) <= 1 || Math.abs(after) <= 1 ? 0.08 : 0 };
    clip = HIDDEN_MASK;
  }
  return {
    position: [coverflowPose(before, width), { ...middle, offset: 0.48 }, coverflowPose(after, width)],
    mask: [{ clipPath: coverflowMask(before) }, { clipPath: clip, offset: 0.48 }, { clipPath: coverflowMask(after) }],
  };
}

export function mirrorFrames(index: number, to: number, width: number, direction: number) {
  const leaving = index === to;
  return {
    position: [leaving ? coverflowPose(-direction, width) : hiddenPose(), { ...hiddenPose(), offset: 0.48 }, leaving ? hiddenPose() : coverflowPose(direction, width)],
    mask: [
      { clipPath: leaving ? coverflowMask(-direction) : HIDDEN_MASK },
      { clipPath: HIDDEN_MASK, offset: 0.48 },
      { clipPath: leaving ? HIDDEN_MASK : coverflowMask(direction) },
    ],
  };
}
