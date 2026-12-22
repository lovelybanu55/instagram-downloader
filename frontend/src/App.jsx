
import { useState, useEffect } from "react";

const API_BASE_URL = "https://instasave-backend-zw6k.onrender.com";

function App() {
  const [url, setUrl] = useState("");
  const [result, setResult] = useState(null);
  const [busyAction, setBusyAction] = useState("");
  const [embedHtml, setEmbedHtml] = useState("");
  const [videoPreviewUrl, setVideoPreviewUrl] = useState("");
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadStage, setDownloadStage] = useState("");

  // Load Instagram's embed script when the Reel preview changes
  useEffect(() => {
    if (!embedHtml) return;

    const script = document.createElement("script");
    script.src = "https://www.instagram.com/embed.js";
    script.async = true;
    document.body.appendChild(script);

    return () => {
      script.remove();
    };
  }, [embedHtml]);

  // Release temporary video URL when replaced or component unmounts
  useEffect(() => {
    return () => {
      if (videoPreviewUrl) {
        window.URL.revokeObjectURL(videoPreviewUrl);
      }
    };
  }, [videoPreviewUrl]);

  // Load the Instagram Reel embed
  const viewReel = async () => {
    if (!url.trim()) {
      setResult({
        valid: false,
        message: "Please enter an Instagram URL."
      });
      return;
    }

    setBusyAction("view");
    setResult(null);
    setEmbedHtml("");
    setVideoPreviewUrl("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/view-reel`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ url })
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to load Reel. Please try again."
        );
      }

      setEmbedHtml(data.html);

      setResult({
        valid: true,
        message: "Reel preview loaded successfully."
      });

    } catch (error) {
      setResult({
        valid: false,
        message: error.message || "Unable to connect to the backend."
      });
    } finally {
      setBusyAction("");
    }
  };

  // Download the MP4 and show it in the in-app video player
  const downloadVideo = async () => {
    if (!url.trim()) {
      setResult({
        valid: false,
        message: "Please enter an Instagram URL."
      });
      return;
    }

    setBusyAction("download");
    setResult(null);
    setDownloadProgress(0);
    setDownloadStage("Preparing your video...");

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/download`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ url })
        }
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));

        throw new Error(
          errorData.detail ||
          errorData.message ||
          "Unable to download this video."
        );
      }

      setDownloadStage("Downloading video...");

      const totalSize = Number(
        response.headers.get("content-length")
      );

      let videoBlob;

      if (response.body && response.body.getReader) {
        const reader = response.body.getReader();
        const chunks = [];
        let receivedSize = 0;

        while (true) {
          const { done, value } = await reader.read();

          if (done) break;

          chunks.push(value);
          receivedSize += value.length;

          if (totalSize > 0) {
            const progress = Math.round(
              (receivedSize / totalSize) * 100
            );

            setDownloadProgress(progress);
          }
        }

        videoBlob = new Blob(chunks, {
          type: "video/mp4"
        });
      } else {
        videoBlob = await response.blob();
        setDownloadProgress(100);
      }

      if (!videoBlob.size) {
        throw new Error("The downloaded video file is empty.");
      }

      setDownloadStage("Preparing video preview...");

      // Create a temporary URL for the MP4
      const downloadUrl = window.URL.createObjectURL(videoBlob);

      // Display the video inside InstaSave
      setVideoPreviewUrl(downloadUrl);

      // Trigger the browser download
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = "instasave_video.mp4";

      document.body.appendChild(link);
      link.click();
      link.remove();

      setDownloadProgress(100);
      setDownloadStage("Download complete!");

      setResult({
        valid: true,
        message: "Video downloaded successfully!"
      });

    } catch (error) {
      setDownloadStage("");

      setResult({
        valid: false,
        message: error.message || "Download failed. Please try again."
      });

    } finally {
      setBusyAction("");
    }
  };

  return (
    <div className="min-h-screen bg-gray-950 text-white flex flex-col items-center justify-center px-4 py-10">

      <h1 className="text-4xl font-bold text-pink-500 mb-3">
        InstaSave
      </h1>

      <p className="text-gray-400 mb-8 text-center">
        Preview and download your authorized Instagram videos
      </p>

      <div className="w-full max-w-lg bg-gray-900 border border-gray-800 p-6 rounded-2xl shadow-xl">

        {/* Instagram URL input */}
        <label className="block text-sm text-gray-300 mb-2">
          Instagram Reel URL
        </label>

        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Paste Instagram URL here..."
          disabled={Boolean(busyAction)}
          className="w-full p-3 rounded-lg bg-gray-800 border border-gray-700 outline-none focus:border-pink-500 disabled:opacity-50"
        />

        {/* View Reel button */}
        <button
          onClick={viewReel}
          disabled={Boolean(busyAction)}
          className="w-full mt-4 bg-pink-600 hover:bg-pink-700 disabled:opacity-50 disabled:cursor-not-allowed p-3 rounded-lg font-semibold transition"
        >
          {busyAction === "view" ? "Loading Reel..." : "View Reel"}
        </button>

        {/* Success and error messages */}
        {result && (
          <div
            className={`mt-5 p-3 rounded-lg text-center text-sm ${
              result.valid
                ? "bg-green-900/30 text-green-400 border border-green-800"
                : "bg-red-900/30 text-red-400 border border-red-800"
            }`}
          >
            {result.message}
          </div>
        )}

        {/* Instagram embed preview */}
        {embedHtml && (
          <div className="mt-6 w-full overflow-hidden rounded-xl bg-white p-3">

            <h2 className="mb-3 text-lg font-bold text-gray-900">
              Instagram Reel Preview
            </h2>

            <div
              className="flex justify-center overflow-hidden"
              dangerouslySetInnerHTML={{ __html: embedHtml }}
            />

            <p className="mt-4 text-sm text-gray-600 text-center">
              Preview provided by Instagram.
            </p>

            <p className="mt-2 text-xs text-gray-500 text-center">
              Download only videos you own or are authorized to download.
            </p>

            {/* Download button */}
            <button
              onClick={downloadVideo}
              disabled={Boolean(busyAction)}
              className="w-full mt-4 bg-green-600 hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed p-3 rounded-lg font-semibold text-white transition"
            >
              {busyAction === "download"
                ? "Preparing Download..."
                : "Download MP4"}
            </button>

          </div>
        )}

        {/* Download progress */}
        {busyAction === "download" && (
          <div className="mt-5">

            <div className="flex justify-between text-sm text-gray-300 mb-2">
              <span>{downloadStage}</span>
              {downloadProgress > 0 && (
                <span>{downloadProgress}%</span>
              )}
            </div>

            <div className="w-full h-2 bg-gray-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-green-500 rounded-full transition-all duration-200"
                style={{
                  width: `${downloadProgress}%`
                }}
              />
            </div>

          </div>
        )}

        {/* Actual MP4 video player */}
        {videoPreviewUrl && (
          <div className="mt-6">

            <h2 className="text-lg font-semibold text-white mb-3">
              Your Video Preview
            </h2>

            <video
              key={videoPreviewUrl}
              src={videoPreviewUrl}
              controls
              playsInline
              className="w-full rounded-xl bg-black"
            />

            <p className="mt-2 text-sm text-green-400 text-center">
              Your video is ready!
            </p>

          </div>
        )}

      </div>

      <p className="mt-6 text-xs text-gray-600 text-center">
        InstaSave — Personal media utility
      </p>

    </div>
  );
}

export default App;
