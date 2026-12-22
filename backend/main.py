from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from urllib.parse import urlparse
import re
import requests
import os

import subprocess
import tempfile
import shutil
from pathlib import Path
from fastapi import HTTPException

import yt_dlp
from fastapi.responses import FileResponse
from starlette.background import BackgroundTask
app = FastAPI(title="InstaSave API")
class URLRequest(BaseModel):
    url: str
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "https://instasave-beige.vercel.app"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def home():
    return {"message": "Welcome to InstaSave API!"}

@app.get("/api/health")
def health_check():
    return {"status": "healthy"}



@app.post("/api/validate-url")
def validate_url(request: URLRequest):

    url = request.url.strip()

    if not url:
        return {
            "valid": False,
            "message": "URL cannot be empty."
        }

    try:
        parsed = urlparse(url)

        valid_domain = parsed.hostname in {
            "instagram.com",
            "www.instagram.com"
        }

        valid_path = re.fullmatch(
            r"/(reel|reels|p|tv)/[A-Za-z0-9_-]+/?",
            parsed.path
        )

        valid_scheme = parsed.scheme == "https"

        valid_port = parsed.port in (None, 443)

        no_credentials = (
            parsed.username is None
            and parsed.password is None
        )

        if not (
            valid_domain
            and valid_path
            and valid_scheme
            and valid_port
            and no_credentials
        ):
            return {
                "valid": False,
                "message": "Please enter a valid Instagram post or Reel URL."
            }

        return {
            "valid": True,
            "message": "Instagram URL format is valid!"
        }

    except ValueError:
        return {
            "valid": False,
            "message": "Invalid URL."
        }
@app.post("/api/download")
def download_video(request: URLRequest):
    url = request.url.strip()

    # Validate the Instagram URL
    try:
        parsed = urlparse(url)

        valid_domain = parsed.hostname in {
            "instagram.com",
            "www.instagram.com"
        }

        valid_path = re.fullmatch(
            r"/(reel|reels|p|tv)/[A-Za-z0-9_-]+/?",
            parsed.path
        )

        if (
            parsed.scheme != "https"
            or not valid_domain
            or not valid_path
            or parsed.port not in (None, 443)
            or parsed.username is not None
            or parsed.password is not None
        ):
            raise HTTPException(
                status_code=400,
                detail="Invalid Instagram URL."
            )

    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid Instagram URL."
        )

    # Create a temporary folder
    temp_dir = tempfile.mkdtemp(prefix="instasave_")

    options = {
        "format": "best[ext=mp4]",
        "outtmpl": str(Path(temp_dir) / "%(id)s.%(ext)s"),
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True
    }

    try:
        # Download using yt-dlp
        with yt_dlp.YoutubeDL(options) as ydl:
            ydl.download([url])

        # Find the downloaded MP4
        video_files = list(Path(temp_dir).glob("*.mp4"))

        if not video_files:
            raise Exception("No MP4 video was available.")

        video_path = video_files[0]

        # Send the actual MP4 file to the browser
        return FileResponse(
            path=str(video_path),
            media_type="video/mp4",
            filename="instasave_video.mp4",
            background=BackgroundTask(
                shutil.rmtree,
                temp_dir,
                ignore_errors=True
            )
        )

    except Exception:
        shutil.rmtree(temp_dir, ignore_errors=True)

        raise HTTPException(
            status_code=400,
            detail="Download failed. The Reel may not be available through this authorized download method."
        )


@app.post("/api/view-reel")
def view_reel(request: URLRequest):
    url = request.url.strip()

    # Validate the Instagram URL
    try:
        parsed = urlparse(url)

        valid_domain = parsed.hostname in {
            "instagram.com",
            "www.instagram.com"
        }

        valid_path = re.fullmatch(
            r"/(reel|reels|p|tv)/[A-Za-z0-9_-]+/?",
            parsed.path
        )

        if (
            parsed.scheme != "https"
            or not valid_domain
            or not valid_path
            or parsed.port not in (None, 443)
            or parsed.username is not None
            or parsed.password is not None
        ):
            return {
                "success": False,
                "message": "Invalid Instagram URL."
            }

    except ValueError:
        return {
            "success": False,
            "message": "Invalid Instagram URL."
        }

    # Request Instagram's official embed information
    try:
        response = requests.get(
            "https://graph.facebook.com/v27.0/instagram_oembed",
            params={
                "url": url,
                "maxwidth": 500,
                "omitscript": "true"
            },
            timeout=15
        )

        if response.status_code != 200:
            return {
                "success": False,
                "message": "Instagram could not provide this Reel. Check whether it is public and embeddable."
            }

        data = response.json()

        if not data.get("html"):
            return {
                "success": False,
                "message": "No embed information was returned."
            }

        return {
            "success": True,
            "html": data["html"],
            "download_available": False,
            "download_message": "Preview loaded. Use Download MP4 for authorized downloads."
        }

    except requests.RequestException:
        return {
            "success": False,
            "message": "Could not connect to Instagram. Please try again."
        }
