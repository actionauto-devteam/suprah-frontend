import Foundation
import AVFoundation
import Capacitor

/// Keeps the WebView meeting audio session active while a call is open,
/// including after the person switches to another app.
@objc(MeetCallAudioPlugin)
public class MeetCallAudioPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "MeetCallAudioPlugin"
    public let jsName = "MeetCallAudio"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
    ]

    @objc func start(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            do {
                let session = AVAudioSession.sharedInstance()
                try session.setCategory(
                    .playAndRecord,
                    mode: .voiceChat,
                    options: [.allowBluetooth, .allowBluetoothA2DP, .defaultToSpeaker]
                )
                try session.setActive(true, options: [])
                call.resolve()
            } catch {
                call.reject("Could not start meeting audio: \(error.localizedDescription)")
            }
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            do {
                try AVAudioSession.sharedInstance().setActive(false, options: [.notifyOthersOnDeactivation])
                call.resolve()
            } catch {
                call.resolve()
            }
        }
    }
}
