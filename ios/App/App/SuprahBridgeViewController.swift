import UIKit
import WebKit
import Capacitor

/// The website cannot tell an Xcode debug install from TestFlight. Both load
/// https://www.suprah-app.com. This controller publishes the APNs environment
/// before any page script runs so token registration uses the matching server.
class SuprahBridgeViewController: CAPBridgeViewController {
    override func webView(with frame: CGRect, configuration: WKWebViewConfiguration) -> WKWebView {
        let source = "window.__SUPRAH_APNS_ENVIRONMENT__='\(SuprahApnsEnvironment.current)';"
        configuration.userContentController.addUserScript(
            WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true)
        )
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = []
        return super.webView(with: frame, configuration: configuration)
    }
}

enum SuprahApnsEnvironment {
    /// Debug → APNs sandbox. Release, TestFlight, and the App Store → production.
    static var current: String {
        #if DEBUG
        return "sandbox"
        #else
        return "production"
        #endif
    }
}
