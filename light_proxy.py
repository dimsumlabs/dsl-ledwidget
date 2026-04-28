import flask
import requests

import os, sys, json

webapp = flask.Flask(__name__)

STATIC_DIR = "./static"
TIMEOUT = 30

MIMES = {
    "html": "text/html",
    "js": "text/javascript",
    "png": "image/png",
}

@webapp.route("/helios<string:suffix>/rgb", methods=["GET"])
def rgb_get(suffix):
    if suffix == "0":
        # special case as flask doesn't match empty string
        suffix = ""
    url = f"http://helios{suffix}.in.dimsumlabs.com/rgb"
    resp = requests.get(url, params=flask.request.args, verify=False, timeout=TIMEOUT)
    return resp.text, resp.status_code

@webapp.route("/helios<string:suffix>/rgb.lua", methods=["POST"])
def rgb_post(suffix):
    if suffix == "0":
        # special case as flask doesn't match empty string
        suffix = ""
    url = f"http://helios{suffix}.in.dimsumlabs.com/rgb.lua"
    resp = requests.post(url, params=flask.request.args, verify=False, timeout=TIMEOUT)
    return resp.text, resp.status_code

@webapp.route("/<path>", methods=["GET"])
def static_root(path):
    # flask should ensure no complex paths, but double check
    _, filename = os.path.split(path)
    if filename != path:
        flask.abort(404)
    full_path = os.path.join(STATIC_DIR, filename)
    if not os.path.exists(full_path):
        flask.abort(404)
    try:
        headers = {}
        _, ext = os.path.splitext(filename)
        if ext.startswith(".") and ext[1:] in MIMES:
            headers["Content-Type"] = MIMES[ext[1:]]

        with open(full_path, "rb") as fd:
            data = fd.read()
            return data, 200, headers
    except OSError:
        flask.abort(500)

@webapp.route("/", methods=["GET"])
def index():
    return flask.redirect(flask.url_for('/index.html'))
