import Foundation
import UIKit
import Capacitor
import YandexMobileAds

@objc(YandexAdsPlugin)
public class YandexAdsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "YandexAdsPlugin"
    public let jsName = "YandexAds"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "initialize", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showRewarded", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showInterstitial", returnType: CAPPluginReturnPromise)
    ]

    private var rewardedAdLoader: RewardedAdLoader?
    private var rewardedAd: RewardedAd?
    private var pendingRewardedCall: CAPPluginCall?
    private var didEarnReward = false

    private var interstitialAdLoader: InterstitialAdLoader?
    private var interstitialAd: InterstitialAd?
    private var pendingInterstitialCall: CAPPluginCall?

    private func topViewController() -> UIViewController? {
        if let vc = self.bridge?.viewController {
            var top = vc
            while let presented = top.presentedViewController {
                top = presented
            }
            return top
        }
        return UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .flatMap { $0.windows }
            .first(where: { $0.isKeyWindow })?.rootViewController
    }

    @objc func initialize(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            MobileAds.initializeSDK()
            call.resolve(["initialized": true])
        }
    }

    @objc func showRewarded(_ call: CAPPluginCall) {
        guard let adUnitId = call.getString("adUnitId"), !adUnitId.isEmpty else {
            call.resolve(["rewarded": false, "error": "Missing adUnitId"])
            return
        }

        DispatchQueue.main.async {
            if let old = self.pendingRewardedCall {
                old.resolve(["rewarded": false, "error": "Superseded"])
            }
            self.pendingRewardedCall = call
            self.didEarnReward = false

            let loader = RewardedAdLoader()
            loader.delegate = self
            self.rewardedAdLoader = loader
            let config = AdRequestConfiguration(adUnitID: adUnitId)
            loader.loadAd(with: config)
        }
    }

    @objc func showInterstitial(_ call: CAPPluginCall) {
        guard let adUnitId = call.getString("adUnitId"), !adUnitId.isEmpty else {
            call.resolve(["shown": false, "error": "Missing adUnitId"])
            return
        }

        DispatchQueue.main.async {
            if let old = self.pendingInterstitialCall {
                old.resolve(["shown": false, "error": "Superseded"])
            }
            self.pendingInterstitialCall = call

            let loader = InterstitialAdLoader()
            loader.delegate = self
            self.interstitialAdLoader = loader
            let config = AdRequestConfiguration(adUnitID: adUnitId)
            loader.loadAd(with: config)
        }
    }
}

// MARK: - RewardedAdLoaderDelegate
extension YandexAdsPlugin: RewardedAdLoaderDelegate {
    public func rewardedAdLoader(_ adLoader: RewardedAdLoader, didLoad rewardedAd: RewardedAd) {
        self.rewardedAd = rewardedAd
        rewardedAd.delegate = self
        guard let vc = topViewController() else {
            pendingRewardedCall?.resolve(["rewarded": false, "error": "No root view controller"])
            pendingRewardedCall = nil
            self.rewardedAd = nil
            return
        }
        rewardedAd.show(from: vc)
    }

    public func rewardedAdLoader(_ adLoader: RewardedAdLoader, didFailToLoadWithError error: AdRequestError) {
        pendingRewardedCall?.resolve(["rewarded": false, "error": error.description])
        pendingRewardedCall = nil
        self.rewardedAd = nil
    }
}

// MARK: - RewardedAdDelegate
extension YandexAdsPlugin: RewardedAdDelegate {
    public func rewardedAd(_ rewardedAd: RewardedAd, didReward reward: Reward) {
        didEarnReward = true
    }

    public func rewardedAd(_ rewardedAd: RewardedAd, didFailToShowWithError error: Error) {
        pendingRewardedCall?.resolve(["rewarded": false, "error": error.localizedDescription])
        pendingRewardedCall = nil
        self.rewardedAd = nil
    }

    public func rewardedAdDidDisappear(_ rewardedAd: RewardedAd) {
        pendingRewardedCall?.resolve(["rewarded": didEarnReward])
        pendingRewardedCall = nil
        self.rewardedAd = nil
        didEarnReward = false
    }
}

// MARK: - InterstitialAdLoaderDelegate
extension YandexAdsPlugin: InterstitialAdLoaderDelegate {
    public func interstitialAdLoader(_ adLoader: InterstitialAdLoader, didLoad interstitialAd: InterstitialAd) {
        self.interstitialAd = interstitialAd
        interstitialAd.delegate = self
        guard let vc = topViewController() else {
            pendingInterstitialCall?.resolve(["shown": false, "error": "No root view controller"])
            pendingInterstitialCall = nil
            self.interstitialAd = nil
            return
        }
        interstitialAd.show(from: vc)
    }

    public func interstitialAdLoader(_ adLoader: InterstitialAdLoader, didFailToLoadWithError error: AdRequestError) {
        pendingInterstitialCall?.resolve(["shown": false, "error": error.description])
        pendingInterstitialCall = nil
        self.interstitialAd = nil
    }
}

// MARK: - InterstitialAdDelegate
extension YandexAdsPlugin: InterstitialAdDelegate {
    public func interstitialAd(_ interstitialAd: InterstitialAd, didFailToShowWithError error: Error) {
        pendingInterstitialCall?.resolve(["shown": false, "error": error.localizedDescription])
        pendingInterstitialCall = nil
        self.interstitialAd = nil
    }

    public func interstitialAdDidDisappear(_ interstitialAd: InterstitialAd) {
        pendingInterstitialCall?.resolve(["shown": true])
        pendingInterstitialCall = nil
        self.interstitialAd = nil
    }
}
