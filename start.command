#!/bin/bash
# Double-click to run Wasla locally (camera & microphone need http://localhost or https).
cd "$(dirname "$0")"
PORT=8080
echo "Wasla is running at: http://localhost:$PORT"
echo "Press Ctrl+C to stop."
( sleep 1; open "http://localhost:$PORT" ) &
python3 -m http.server $PORT --bind 127.0.0.1
