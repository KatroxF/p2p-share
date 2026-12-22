# P2P File Share

P2P File Share is a browser-based, peer-to-peer file transfer application. A sender creates a six-character room, a receiver joins with that code, and WebRTC establishes an encrypted data channel between the browsers. The FastAPI server provides room signaling and temporary TURN credentials; it is not used to store or forward file contents.

## Features

- Direct browser-to-browser file transfer with WebRTC data channels
- Six-character room codes
- Room and TURN endpoint rate limiting
- STUN support for peer discovery
- Optional authenticated TURN relay support
- Flow-control for large files using browser `bufferedamountlow` events
- Transfer progress, transfer speed, download status, and direct/relay route detection
- Responsive UI with light and dark color schemes
- Automatic download when the receiver receives the complete file
- File integrity check based on the announced and received byte counts

## Architecture

```mermaid
flowchart LR
    Sender["Sender browser"]
    Receiver["Receiver browser"]
    FastAPI["FastAPI server"]
    Redis["Redis"]
    STUN["Public STUN server"]
    TURN["Optional TURN server"]

    Sender -->|"1. POST /rooms"| FastAPI
    FastAPI -->|"2. Redis-backed room/TURN rate limits"| Redis
    FastAPI -->|"3. Room code"| Sender

    Sender <-->|"4. WebSocket signaling: offer, answer, ICE"| FastAPI
    Receiver <-->|"Join /ws/{code}"| FastAPI

    Sender <-->|"STUN candidate discovery"| STUN
    Receiver <-->|"STUN candidate discovery"| STUN
    Sender <-->|"Fallback TURN media relay"| TURN
    Receiver <-->|"Fallback TURN media relay"| TURN

    Sender ==>|"5. Encrypted WebRTC SCTP file data channel"| Receiver

    classDef browser fill:#e8f0ff,stroke:#2b59ff,color:#14201c
    classDef server fill:#fff3df,stroke:#c77700,color:#14201c
    classDef network fill:#eaf7ef,stroke:#1b8a5a,color:#14201c

    class Sender,Receiver browser
    class FastAPI,Redis server
    class STUN,TURN network
```

### Component flow

1. The sender selects a file and requests a room from `POST /rooms`.
2. The FastAPI backend creates a random six-character room code and tracks up to two WebSocket peers in memory.
3. The receiver enters the code and opens `/ws/{code}`.
4. The server only relays SDP offers, SDP answers, and ICE candidates through WebSockets. It does not receive the file payload.
5. The sender creates an SCTP/Reliable WebRTC data channel.
6. File metadata is sent first, followed by binary chunks of 16 KiB. The receiver builds a browser `Blob` and exposes it as a download.
7. Once the peer connection is ready, the signaling WebSocket can be closed.

## Technology stack

| Area | Technology |
|---|---|
| Backend | Python, FastAPI, Starlette, WebSockets |
| Signaling state | In-process room manager; Redis used for rate limiting |
| Peer-to-peer transport | WebRTC, ICE, STUN, optional TURN |
| Frontend | HTML, CSS, browser JavaScript modules |
| Browser APIs | `RTCPeerConnection`, `RTCDataChannel`, `File.slice()`, `Blob`, Clipboard |
| TURN authentication | coturn-style ephemeral credentials generated with HMAC-SHA1 |

## Repository structure

```text
.
├── backend/
│   └── app/
│       ├── core/
│       │   └── config.py        # Loads environment variables
│       ├── db/
│       │   └── redis.py         # Redis connection configuration
│       ├── Schemas/
│       │   └── schemas.py       # Pydantic API response models
│       ├── utils/
│       │   ├── room_manager.py  # Room creation, peer limits, and signaling relay
│       │   ├── rate_limit.py    # Redis-backed endpoint rate limiting
│       │   └── turn.py          # STUN and ephemeral TURN credential generation
│       └── main.py              # FastAPI routes and static frontend mount
├── frontend/
│   ├── js/
│   │   ├── app.js               # Application coordination and state
│   │   ├── signaling.js         # Room HTTP and WebSocket clients
│   │   ├── webrtc.js            # Peer connection and ICE/SDP handling
│   │   ├── sender.js            # Chunked file sending and backpressure
│   │   ├── receiver.js          # Metadata, chunk, and completion handling
│   │   └── ui.js                # DOM and status updates
│   ├── index.html               # Application markup
│   └── style.css                # Responsive light/dark UI
├── .env                         # Local environment template
└── turnserver.conf              # Example coturn configuration
```

## API and signaling

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/health` | Report server status and the number of active in-memory rooms |
| `POST` | `/rooms` | Create a room and return a six-character code |
| `GET` | `/turn-credentials` | Return STUN and configured TURN ICE servers |
| `WS` | `/ws/{code}` | Exchange signaling messages between the room's two peers |
| `GET` | `/` | Serve the browser application |

The room manager allows at most two peers per room. Invalid room codes receive WebSocket close code `4004`; full rooms receive `4003`.

Signaling messages include:

- `offer` - WebRTC session description
- `answer` - WebRTC session description
- `ice` - Network candidate
- `peer-joined` - Notifies the first peer to create an offer
- `peer_left` - Room peer-disconnect notification from the backend

## Setup

### Prerequisites

- Python 3.10 or newer
- Redis
- A browser with WebRTC data-channel support
- Optional: coturn for connections across restrictive networks

### 1. Clone the repository

```bash
git clone https://github.com/KatroxF/p2p-share.git
cd p2p-share
```

### 2. Configure environment variables

The repository includes `.env`:

```dotenv
REDIS_URL=redis://localhost:6379/0
TURN_SECRET=
TURN_HOST=
TURN_PORT=3478
```

`REDIS_URL` is used by room-creation and TURN-request rate limiting. Redis must be reachable when the backend starts.

TURN values are optional. If `TURN_SECRET` or `TURN_HOST` is missing, the backend returns the public Google STUN server only.

Example TURN configuration:

```dotenv
REDIS_URL=redis://localhost:6379/0
TURN_SECRET=<your-long-random-coturn-static-auth-secret>
TURN_HOST=<turn-server-ip-or-hostname>
TURN_PORT=3478
```

### 3. Install Python dependencies

The repository does not currently include a dependency manifest. Install the required packages directly:

```bash
python -m venv .venv
source .venv/bin/activate
pip install fastapi "uvicorn[standard]" redis python-dotenv
```

Start Redis separately:

```bash
redis-server
```

### 4. Run the application

```bash
cd backend
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Open `http://localhost:8000` in two browser tabs or devices.

For a relay-only connection test, open the receiver or both peers with:

```text
http://localhost:8000/?relay
```

## Using the app

1. Choose a file in the sender tab.
2. Click **Create room**.
3. Copy the six-character room code.
4. Enter the code in the receiver tab and click **Join room**.
5. Wait for the WebRTC connection to become ready.
6. The receiver receives a download link automatically; the file can also be downloaded manually.

For WebRTC to work across different networks, configure TURN. Local network and well-configured NAT environments may work with STUN only.

## TURN/coturn configuration

`turnserver.conf` is a starting point for a coturn deployment:

- UDP and TLS listening ports
- External and private IP mapping
- Ephemeral `use-auth-secret` authentication
- Port range `49152-49252`
- Private-network peer filtering

Before production use, replace placeholders such as `EC2_PUBLIC_IP`, `EC2_PRIVATE_IP`, `yourdomain.com`, and `<long random secret>`, and keep the same secret in `.env` as `TURN_SECRET`.

The frontend also supports forcing TURN relay mode through `?relay`. This is useful for diagnosing whether direct peer connectivity is available.

## Transfer behavior

- Chunk size: 16 KiB
- Read block size: 1 MiB
- High browser-data-channel buffer threshold: 1 MiB
- Low browser-data-channel buffer threshold: 256 KiB
- Metadata format: JSON with `type`, `name`, `size`, and `mime`
- Completion marker: JSON message with `type: "done"`
- Completion validation: received byte count must equal the metadata file size

The sender pauses when the data channel buffer grows too large and resumes when the browser signals a low buffered amount.

## Privacy and security

- File bytes are sent directly through WebRTC and are not written to the FastAPI server or Redis.
- Room and signaling state are in-memory and are lost when the backend process restarts.
- The signaling server sees room codes and WebRTC SDP/ICE messages, not file contents.
- TURN can relay encrypted peer traffic if direct connectivity is unavailable.
- Room creation and TURN credential requests are rate-limited by client IP.
- TURN credentials are short-lived, generated for one hour by default.
- Anyone who knows an active room code can attempt to join it, although it is limited to two peers.
- This project does not add application-level user authentication or end-to-end file encryption beyond the transport security provided by WebRTC.

## Current implementation considerations

- Room membership and code state are process-local, so multiple FastAPI workers or restarts do not share rooms.
- Redis is used for rate limiting rather than room persistence.
- There is no automatic room expiration; rooms are removed after their peers disconnect.
- The transfer protocol has no per-chunk cryptographic checksum or reconstruction sequence number.
- Receiver completion is validated by total bytes, not by file content or chunk hashes.
- Browser refresh or network loss may end an active transfer.
- The project has no license file and no automated test suite or CI configuration.
- The repository does not include `requirements.txt`, `package.json`, or container/deployment configuration.
- The backend currently has two startup/runtime import issues to resolve before a clean first run: `main.py` imports the lowercase `app.schemas` path while the directory is named `Schemas`, and `rate_limit.py` imports `redis_client` from `redis.py`, which currently exports no such name.
- Peer disconnect signaling uses `peer_left` in `room_manager.py`, while the frontend listens for `peer-left`; the two names should be aligned.
- `create_room()` contains temporary `STEP` debug prints.

## Development notes

- The backend serves static files from the `frontend` directory and therefore can be used as a single-process FastAPI application.
- The UI is framework-free and uses ES modules.
- Cross-origin behavior is enabled by the FastAPI CORS middleware.
- The frontend automatically uses `wss://` when the page is loaded over HTTPS and `ws://` when it is loaded over HTTP.
- A public Google STUN server is the fallback ICE source.

## Contributing

1. Fork the repository.
2. Create a focused feature branch.
3. Make and test your changes locally.
4. Open a pull request describing the behavior and any infrastructure requirements.
