import SwiftUI
import WebKit

final class WebViewModel: NSObject, ObservableObject, WKNavigationDelegate {
    @Published var urlString: String = "https://x1.ninja"
    @Published var pageTitle: String = "X1 Charts"
    @Published var canGoBack: Bool = false
    @Published var canGoForward: Bool = false
    @Published var isLoading: Bool = false

    private weak var webView: WKWebView?

    func attach(_ webView: WKWebView) {
        self.webView = webView
        self.webView?.navigationDelegate = self
        load(urlString: urlString)
    }

    func load(urlString: String) {
        let cleaned = urlString.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let url = URL(string: cleaned) else { return }
        webView?.load(URLRequest(url: url))
    }

    func goBack() { webView?.goBack() }
    func goForward() { webView?.goForward() }
    func reload() { webView?.reload() }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        isLoading = true
        updateNavState(webView)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        isLoading = false
        pageTitle = webView.title ?? "X1 Charts"
        urlString = webView.url?.absoluteString ?? urlString
        updateNavState(webView)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        isLoading = false
        updateNavState(webView)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        isLoading = false
        updateNavState(webView)
    }

    private func updateNavState(_ webView: WKWebView) {
        canGoBack = webView.canGoBack
        canGoForward = webView.canGoForward
    }
}

struct WebView: UIViewRepresentable {
    @ObservedObject var model: WebViewModel

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        let view = WKWebView(frame: .zero, configuration: config)
        view.allowsBackForwardNavigationGestures = true
        model.attach(view)
        return view
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        // Intentionally left blank. Navigation is driven by the model.
    }
}
