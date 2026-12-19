export const themeKey = 'relay-theme'
export const chromeColors = { light: '#eef0f3', dark: '#16110f' } as const
export type Theme = keyof typeof chromeColors

// Static exports cannot read browser preferences. Run before the first paint, even offline.
export const bootstrapTheme = `(function () {
  try {
    if (localStorage.getItem('${themeKey}') !== 'dark') return
    document.documentElement.dataset.theme = 'dark'
    const themeColor = document.querySelector('meta[name="theme-color"]')
    if (themeColor) themeColor.content = '${chromeColors.dark}'
    const colorScheme = document.querySelector('meta[name="color-scheme"]')
    if (colorScheme) colorScheme.content = 'dark'
  } catch {}
})()`
