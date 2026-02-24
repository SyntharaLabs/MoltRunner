import SwiftUI
import UIKit

struct ContentView: View {
    @StateObject private var web = WebViewModel()
    @State private var inputURL: String = "https://x1.ninja"
    @State private var tokenInput: String = ""
    @State private var recentPairs: [String] = RecentPairsStore.load()

    var body: some View {
        NavigationStack {
            VStack(spacing: 12) {
                header
                addressBar
                quickActions
                recentChips
                WebView(model: web)
                    .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
                    .overlay(alignment: .topTrailing) {
                        if web.isLoading {
                            ProgressView()
                                .padding(10)
                                .background(.ultraThinMaterial, in: Capsule())
                                .padding(10)
                        }
                    }
            }
            .padding(16)
            .navigationBarHidden(true)
            .background(Color(.systemGroupedBackground))
        }
        .onAppear {
            inputURL = web.urlString
            recentPairs = RecentPairsStore.load()
        }
    }

    private var header: some View {
        HStack {
            VStack(alignment: .leading, spacing: 4) {
                Text("X1 Charts")
                    .font(.system(size: 28, weight: .bold, design: .rounded))
                Text(web.pageTitle)
                    .font(.system(size: 14, weight: .medium))
                    .foregroundStyle(.secondary)
            }
            Spacer()
            HStack(spacing: 10) {
                Button(action: pasteAndOpen) {
                    Image(systemName: "doc.on.clipboard")
                }

                Button(action: web.goBack) {
                    Image(systemName: "chevron.left")
                }
                .disabled(!web.canGoBack)

                Button(action: web.goForward) {
                    Image(systemName: "chevron.right")
                }
                .disabled(!web.canGoForward)

                Button(action: web.reload) {
                    Image(systemName: "arrow.clockwise")
                }
            }
            .buttonStyle(.bordered)
        }
    }

    private var addressBar: some View {
        HStack(spacing: 8) {
            TextField("Enter chart URL", text: $inputURL)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled(true)
                .textFieldStyle(.roundedBorder)

            Button("Go") {
                let url = inputURL.isEmpty ? "https://x1.ninja" : inputURL
                openTarget(url)
            }
            .buttonStyle(.borderedProminent)
        }
    }

    private var quickActions: some View {
        VStack(spacing: 8) {
            HStack(spacing: 8) {
                Button("Open X1 Ninja") {
                    openTarget("https://x1.ninja")
                }
                .buttonStyle(.bordered)

                Button("Open X1 DEX") {
                    openTarget("https://x1.dex.xyz")
                }
                .buttonStyle(.bordered)
            }

            HStack(spacing: 8) {
                TextField("Paste token address or symbol", text: $tokenInput)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled(true)
                    .textFieldStyle(.roundedBorder)

                Button("Quick Paste") {
                    pasteAndOpen()
                }
                .buttonStyle(.bordered)

                Button("Search") {
                    let q = tokenInput.trimmingCharacters(in: .whitespacesAndNewlines)
                    guard !q.isEmpty else { return }
                    openTarget(q)
                }
                .buttonStyle(.borderedProminent)
            }
        }
    }

    private var recentChips: some View {
        VStack(alignment: .leading, spacing: 6) {
            if !recentPairs.isEmpty {
                Text("Recent Pairs")
                    .font(.system(size: 12, weight: .semibold))
                    .foregroundStyle(.secondary)

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(recentPairs, id: \.self) { pair in
                            Button {
                                openTarget(pair)
                            } label: {
                                Text(pair)
                                    .font(.system(size: 12, weight: .medium, design: .rounded))
                                    .lineLimit(1)
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 6)
                            }
                            .buttonStyle(.bordered)
                        }
                    }
                }
            }
        }
    }

    private func pasteAndOpen() {
        if let pasted = UIPasteboard.general.string?.trimmingCharacters(in: .whitespacesAndNewlines),
           !pasted.isEmpty {
            tokenInput = pasted
            openTarget(pasted)
        }
    }

    private func openTarget(_ raw: String) {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }

        let url: String
        if trimmed.hasPrefix("http://") || trimmed.hasPrefix("https://") {
            url = trimmed
        } else if trimmed.contains("x1.ninja/pair/") {
            url = "https://\(trimmed)"
        } else {
            let encoded = trimmed.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? trimmed
            url = "https://x1.ninja/pair/\(encoded)"
        }

        web.load(urlString: url)
        inputURL = url

        if url.contains("/pair/") {
            RecentPairsStore.add(url)
            recentPairs = RecentPairsStore.load()
        }
    }
}

#Preview {
    ContentView()
}

enum RecentPairsStore {
    private static let key = "recent_pairs"
    private static let maxCount = 8

    static func load() -> [String] {
        UserDefaults.standard.stringArray(forKey: key) ?? []
    }

    static func add(_ url: String) {
        var items = load()
        items.removeAll(where: { $0 == url })
        items.insert(url, at: 0)
        if items.count > maxCount {
            items = Array(items.prefix(maxCount))
        }
        UserDefaults.standard.set(items, forKey: key)
    }
}
