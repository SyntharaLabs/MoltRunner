# X1 Charts iOS App (SwiftUI)

This is a clean SwiftUI shell that loads charts from `x1.ninja` in a WKWebView. It includes:
- Address bar
- Back/forward/reload
- Quick buttons for X1 Ninja and X1 DEX
- A token search field (uses `/pair/<pairAddress>` — update if the endpoint changes)

## How to run in Xcode
1. Open Xcode
2. File -> New -> Project -> iOS App
3. Name it `X1Charts`, Interface **SwiftUI**, Language **Swift**
4. Replace the generated files with the ones in this folder:
   - `X1ChartsApp.swift`
   - `ContentView.swift`
   - `WebView.swift`

## Optional improvements
- If the chart URL pattern changes, update it in `ContentView.swift`.
- If you have an API, I can replace the web view with native charts.
