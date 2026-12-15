import React from "react";
import PMlogo from "../../../assets/images/PMlogo.png";
import "./DownloadApp.css";

// Always the newest APK on GitHub. Once the app is live on Google Play, put its
// https://play.google.com/... link here and the section changes its wording to match.
const ANDROID_APP_URL =
  "https://github.com/lanny365/pmmarkethub/releases/latest/download/app-release.apk";
const isOnPlayStore = ANDROID_APP_URL.startsWith("https://play.google.com/");

const DownloadApp = () => {
  return (
    <section className="download-app-section">
      <div className="container">
        <div className="download-app-content">
          <div className="download-app-left">
            <div className="download-app-image-wrapper">
              <div className="phone-mockup">
                <div className="phone-screen">
                  <div className="app-icon-large">
                    <img src={PMlogo} alt="PM Logo" className="phone-app-icon" />
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="download-app-right">
            <h2 className="download-app-title">WHAT ARE YOU WAITING FOR?</h2>
            <p className="download-app-text">DOWNLOAD THE PM APP FOR ANDROID</p>
            {isOnPlayStore ? (
              <a href={ANDROID_APP_URL} className="download-app-button" target="_blank" rel="noreferrer">
                Get it on Google Play
              </a>
            ) : (
              <>
                <a href={ANDROID_APP_URL} className="download-app-button">
                  Download for Android
                </a>
                <ol className="download-app-steps">
                  <li>Tap the download button on your Android phone.</li>
                  <li>Open the file when the download finishes.</li>
                  <li>If your phone asks, allow installs from your browser, then tap Install.</li>
                </ol>
              </>
            )}
            <p className="download-app-note">For Android 7.0 or newer</p>
          </div>
        </div>
      </div>
    </section>
  );
};

export default DownloadApp;

