# Accessibility and responsive layout validation

Task 8: isolated Chromium browser validation of the real `index.js` entrypoint and its production UI modules, using the repository's mocked host fixture. No production, shared fixture, installed-profile, or package changes were made by this task. No generation requests, paid calls, commits or pushes.

## Verified

`npx playwright test test/browser/v3-accessibility-layout.behavior.spec.js --workers=1 --output=scratch/v3-validation/accessibility-playwright`

Result: **6 passing diagnostic/behavior scenarios**, light and dark simulated host themes at 320, 390 and 1280 CSS pixels, 900px tall. Each scenario scans all three settings tabs (Connection, Preferences, Gallery), image viewer, Details, Details scene editor, correction, and Gallery-clear confirmation: **48 axe scans and 48 screenshots**. axe-core 4.14.0 runs unsuppressed WCAG 2 A/AA and WCAG 2.1 AA tag rules. Full node selectors, HTML, checks and reasons are retained for both `violations` and `incomplete`.

Behavior assertions verify actual tab selection/Home navigation, dialog accessible names, named scene/correction inputs, 16 forward/backward Tab steps contained within every open dialog, horizontal viewport/internal modal bounds, Escape dismissal, focus restoration to the Gallery preview and Clear Gallery button, and safe default Cancel focus. Every scenario verifies zero provider calls, unexpected network requests and browser errors. All 48 captured surfaces had document scroll width within viewport width.

Reproduction artifacts default to the ignored `scratch/v3-validation/accessibility/` directory; override with `CIG_ACCESSIBILITY_DIR`. Original campaign artifacts are retained locally outside the repository and are not published. Files use `{light|dark}-{320|390|1280}-{surface}.{json|png}`; six `*-summary.json` files contain rule IDs, impact, selectors and layout. Screenshot spot review included light/mobile Preferences, dark/mobile scene editor and light/desktop correction.

## Accessibility result: manual review remains required

There are **0 reported axe violation rule results and 28 incomplete rule results** across the 48 scans. The passing behavior tests are not a clean accessibility acceptance result.

| Incomplete rule | Surface and occurrence count | Selector / reason |
| --- | --- | --- |
| `aria-prohibited-attr` | Details 6; scene editor 6 | `p[data-details="scene"]`: focusable paragraph has `aria-label="Effective scene"` without a valid naming role; axe reports that this label is not well supported on a paragraph. |
| `color-contrast` | Scene editor 6 | Scene heading, scene paragraph and editor label; some content is clipped or obscured after keyboard navigation and axe cannot determine background. |
| `color-contrast` | Correction 6 | `form > p:nth-child(2)`; axe cannot determine background due to a reported partial overlap. |
| `color-contrast` | Gallery-clear 4 (mobile) | `#cig-gallery-clear-description`; reported partial overlap prevents an automatic contrast result. |

Proposed follow-ups: assess a semantically valid label/role for the focusable scene region with an actual screen reader; review sticky Details header and scrolling at mobile widths (the dark-320 scene-editor capture shows the heading partly clipped after keyboard navigation); manually measure contrast in the unresolved regions and repeat scans at other scroll positions. Contrast incomplete results are not confirmed low-contrast violations. No fixes or rule suppressions are included.

Strict acceptance probe deliberately also rejects incomplete results:

```powershell
$env:CIG_ASSERT_AXE_CLEAN='1'
npx playwright test test/browser/v3-accessibility-layout.behavior.spec.js --workers=1 --output=scratch/v3-validation/accessibility-strict-probe --grep 'light 320'
Remove-Item Env:CIG_ASSERT_AXE_CLEAN
```

Observed strict result: **1 failed**, exit 1, identifying five incomplete surface/rule pairs (Details ARIA; scene-editor ARIA and contrast; correction contrast; Gallery-clear contrast). The separately retained repro launcher is `accessibility/strict-acceptance-probe.ps1`; failing Playwright evidence is under `scratch/v3-validation/accessibility-strict-probe/` in the validation worktree. Normal diagnostic mode keeps those findings visible in JSON without pretending they passed manual acceptance.

## Harness and acceptance limits

The original fixture lacks document language/title and native host styling. The owned test supplies root `lang=en`, a document title, light/dark `color-scheme`, authentic `SmartThemeBodyColor`, `SmartThemeBlurTintColor`, `SmartThemeQuoteColor`, `SmartThemeBorderColor`, `SmartThemeWarningColor` variable names, and generic host typography/control/flex class styling. It does not repair application labels, roles, attributes or application-specific layout. Theme values are synthetic, not copied from a verified installed host. No rule is disabled.

Scans cover the normal linked-provider settings state and seeded Gallery record, not every advanced disclosure, provider credential state, error/loading state or custom-connection form. Modal geometry checks cover horizontal reflow, not complete visibility of all vertically scrollable content. 320px is a reflow proxy, not an actual 400% browser-zoom test. Native host CSS/themes, screen-reader announcements, physical mobile devices, voice/switch input, high-contrast modes, reduced-motion behavior and manual native contrast acceptance remain **not verified**.
