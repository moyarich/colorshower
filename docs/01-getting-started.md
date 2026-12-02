# Getting started

ColorShower adds inline color swatches and native picker presentations in VS Code, VS Code for the Web and supported Monaco hosts.

## Install

Install the `@moyarich/colorshower` package from GitHub Packages, or use a compatible VS Code extension host that supports the ColorShower extension.

Enable `editor.colorDecorators` in your editor settings, then select a swatch to inspect or change a color.

## Supported syntax

Hex, named colors, RGB, HSL, HWB, Lab/LCH, OKLab/OKLCH, `color()`, weighted and nested `color-mix()`, and relative color syntax with `calc()` are supported.

## CSS color variables

Declare a color in one stylesheet and reference it in another:

```css
:root {
  --brand: oklch(60% 0.15 250);
  --primary: var(--brand);
}

.button {
  color: var(--primary);
  background: color-mix(in oklch, var(--brand), white 20%);
}
```

Resolved references have color swatches. Edit the original declaration to change the color while preserving references. Missing variables can use explicit fallbacks. Color completion is available inside `var()`.

Configure discovery with `colorshower.variables.include` and `colorshower.variables.exclude` glob strings. By default CSS, SCSS and Less files are indexed, excluding dependency and generated directories. Open stylesheet contents take precedence over saved files.

## Limitations

ColorShower reads source code rather than a rendered page. It resolves unambiguous CSS custom properties from indexed stylesheets and open documents. It does not evaluate the rendered cascade, `currentColor`, system colors or which `light-dark()` branch is active. Conflicting variable declarations do not produce a resolved swatch. Advanced colors are presented as sRGB and may be clipped.

Try the [color examples](../examples/colors.css) in the playground.

## Editor provider compatibility

ColorShower leaves hover and go-to-definition to existing language services by default. Color-specific supplemental providers are optional:

```json
{
  "colorshower.variables.hover": false,
  "colorshower.variables.goToDefinition": false
}
```

Enable either setting only when you want ColorShower to contribute additional results for unambiguously resolved color variables. VS Code can combine results from multiple providers; ColorShower does not replace or disable them. Native color swatches remain independent of these options.
