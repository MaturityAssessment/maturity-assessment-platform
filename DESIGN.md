# Design brief

## Goal

A professional UI, ready to sell. That means intuitive and easy to use: at any moment a
person knows where they are, what is left, and what to do next. The goal is always to
improve.

## Context

- Users are mostly SMEs with limited time and little assessment expertise, working
  alone or as a team. Experts build models and evaluate submissions.
- The platform's look is the reference, not a rule: challenge it when there is a
  better option. Proposals must keep usability first.
- Shared assessments, organization and campaign screens have minimal, functional UI
  only. Do not treat them as the norm.
- Desktop first; must stay usable on mobile.

## Current focus: the assessment flow

From the assessment overview through modules and practices to review and submission,
including shared work by a team.

## Decisions

- **Layout:** direction A, "Focused workspace", from the
  [mockups](https://claude.ai/artifact/ApkTYPiYesoXeUhZooSp82#artboard-Main). One header
  for all assessment screens, a module/practice tree, and one primary action in a bottom
  bar. Its visual treatment is still open.
- **Shared editing:** no explicit "Start editing" or "Save and leave". Opening an assigned
  practice starts editing; leaving it, closing the tab or going idle releases it. Someone
  else's practice opens read-only with a notice saying who.
- **Idle release:** 10 minutes without input saves and releases the practice; returning shows a
  notice and reopens it if still free.
- **Shared submission:** goes through the same Review step as individual work before submitting.
- **Approved backend change:** when someone opens a practice they already hold (reload,
  second tab), their new view takes over and the old one becomes read-only.

## Reference

- `docs/ux-baseline-2026-11-29/`: findings and screenshots of the UI before redesign.
- `docs/ui-design-review.md`: earlier issue list from source review.
