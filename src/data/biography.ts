/**
 * The facts of Christian's Army service and studies, confirmed by him on
 * 2026-12-26. The Person JSON-LD and the FAQs read the dates and the university
 * from here; biography.test.ts and scripts/press-kit.test.mjs hold the prose that
 * states them (the /about story, the essay author box, the press kit bio) to the
 * same numbers. After changing one, update that prose and
 * scripts/pdf-content/documents.mjs, then run node scripts/draw-pdfs.mjs and
 * node scripts/build-press-kit-zip.mjs (scripts/pdf-documents.test.mjs).
 *
 * The ten years are Army service. Only five of them were in Special Forces, so
 * never write "a decade in Special Forces" (or Special Operations).
 */
export const ARMY_SERVICE = {
  start: 2012,
  end: 2022,
  specialForcesYears: 5,
} as const;

/** Enrolled, not graduated: he is a student there, never an alumnus or faculty. */
export const UNIVERSITY = {
  name: 'Arizona State University',
  url: 'https://asu.edu',
} as const;
