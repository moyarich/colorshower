# Getting started

ColorShower adds inline color swatches and native picker presentations in VS Code, VS Code for the Web and supported Monaco hosts.

## Install

Install the `@moyarich/colorshower` package from GitHub Packages, or use a compatible VS Code extension host that supports the ColorShower extension.

Enable `editor.colorDecorators` in your editor settings, then select a swatch to inspect or change a color.

## Supported syntax

Hex, named colors, RGB, HSL, HWB, Lab/LCH, OKLab/OKLCH, `color()`, weighted and nested `color-mix()`, and relative color syntax with `calc()` are supported.

## Limitations

ColorShower reads source code rather than a rendered page. It does not evaluate `var()`, `currentColor`, system colors or which `light-dark()` branch is active. Advanced colors are presented as sRGB and may be clipped.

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
