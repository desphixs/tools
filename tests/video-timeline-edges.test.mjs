import assert from "node:assert/strict";
import test from "node:test";
import { sliceTimeline, timelineDuration, trimOuterTimelineGaps } from "../src/features/shared/video-timeline.ts";

test("removes leading and trailing empty space while preserving an internal gap", () => {
  const clips = [
    { id: "a", start: 3, end: 5, at: 3, timelineEnd: 15 },
    { id: "b", start: 8, end: 10, at: 8, timelineEnd: 15 },
  ];
  const result = trimOuterTimelineGaps(clips);
  assert.deepEqual(result, [
    { id: "a", start: 3, end: 5, at: 0 },
    { id: "b", start: 8, end: 10, at: 5 },
  ]);
  assert.equal(timelineDuration(result), 7);
  assert.equal(clips[0].at, 3);
});

test("removes a deleted or trimmed ending from the exported duration", () => {
  const clips = [{ id: "a", start: 0, end: 4.25, at: 0, timelineEnd: 12 }];
  assert.equal(timelineDuration(trimOuterTimelineGaps(clips)), 4.25);
});

test("rebases a selected export range without closing gaps between kept clips", () => {
  const clips = [
    { id: "a", start: 0, end: 4, at: 0, timelineEnd: 12 },
    { id: "b", start: 7, end: 10, at: 7, timelineEnd: 12 },
  ];
  const result = trimOuterTimelineGaps(sliceTimeline(clips, 2, 11));
  assert.deepEqual(result, [
    { id: "a", start: 2, end: 4, at: 0 },
    { id: "b", start: 7, end: 10, at: 5 },
  ]);
  assert.equal(timelineDuration(result), 8);
});

test("supports legacy gap-free timelines and empty input", () => {
  const clips = [{ id: "a", start: 4, end: 6 }, { id: "b", start: 9, end: 12 }];
  assert.deepEqual(trimOuterTimelineGaps(clips), [
    { id: "a", start: 4, end: 6, at: 0 },
    { id: "b", start: 9, end: 12, at: 2 },
  ]);
  assert.deepEqual(trimOuterTimelineGaps([]), []);
});
