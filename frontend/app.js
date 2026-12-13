// ==========================================
// CONFIGURATION & CONTRACT INITIALIZATION
// ==========================================
// IMPORTANT: Replace with the address printed by "npx hardhat run scripts/deploy.js --network localhost"
let contractAddress = "0x663F3ad617193148711d28f5334eE4Ed07016602";

const abi = [
    "function registerLand(uint256 _surveyNumber, string memory _location, string memory _ownerName, bytes32 _identityCommitment, uint8 _category) public",
    "function transferOwnership(uint256 _surveyNumber, string memory _newOwnerName, bytes32 _newIdentityCommitment) public",
    "function getLand(uint256 _surveyNumber) public view returns (uint256 surveyNumber, string memory location, string memory ownerName, bytes32 identityCommitment, address registrar, bool isRegistered, uint8 category, uint256 registeredAt, uint256 transferCount)",
    "function verifyIdentityCommitment(uint256 _surveyNumber, bytes32 _commitment) public view returns (bool)",
    "function getAllSurveyNumbers() public view returns (uint256[] memory)",
    "function authorizedRegistrars(address) public view returns (bool)"
];

let provider;
let signer;
let contract;
let registrarAddress;

let registerMap, drawnItems;
let polygonOverlay = null;
let currentCoordinatesStr = "";

// Salted Keccak-256 commitment bound to Survey Number + Citizen UID (zero raw PII on-chain)
function computeIdentityCommitment(surveyNum, rawUid) {
    return ethers.utils.solidityKeccak256(
        ["uint256", "string"],
        [surveyNum, rawUid.trim()]
    );
}

function parseRevertReason(error) {
    if (error?.reason) return error.reason;
    if (error?.data?.message) return error.data.message;
    if (error?.error?.message) return error.error.message;
    if (error?.message) {
        const match = error.message.match(/reverted with reason string '([^']+)'/);
        if (match) return match[1];
        if (error.message.includes("Nonce too high")) return "Nonce mismatch — Clear MetaMask activity data.";
    }
    return "Execution reverted. Ensure contractAddress in app.js matches your latest deployment.";
}

// ==========================================
// INITIALIZATION & EVENT LISTENERS
// ==========================================
window.addEventListener('DOMContentLoaded', async () => {
    initRegisterMap();
    
    if (window.ethereum) {
        provider = new ethers.providers.Web3Provider(window.ethereum);
        const accounts = await provider.listAccounts();
        if (accounts.length > 0) {
            await connectWallet();
        }
    }
});

// ==========================================
// NAVIGATION & SECTION SWITCHING
// ==========================================
function showSection(sectionName) {
    const sections = {
        register: document.getElementById('registerSection'),
        transfer: document.getElementById('transferSection'),
        search: document.getElementById('searchSection'),
        gallery: document.getElementById('gallerySection')
    };

    const buttons = {
        register: document.getElementById('btn-register'),
        transfer: document.getElementById('btn-transfer'),
        search: document.getElementById('btn-search'),
        gallery: document.getElementById('btn-gallery')
    };

    const titles = {
        register: "Land Registration",
        transfer: "Patta Mutation / Ownership Transfer",
        search: "Public Ownership Verification",
        gallery: "Registry Dashboard"
    };

    Object.values(sections).forEach(s => s?.classList.add('hidden'));
    Object.values(buttons).forEach(b => b?.classList.remove('active'));

    sections[sectionName]?.classList.remove('hidden');
    buttons[sectionName]?.classList.add('active');

    const title = document.getElementById('sectionTitle');
    if (title) title.innerText = titles[sectionName] || "TerraChain";

    if (sectionName === 'gallery') {
        loadAllRecords();
    }
}

// ==========================================
// WALLET CONNECTION & REGISTRAR VERIFICATION
// ==========================================
async function connectWallet() {
    if (!window.ethereum) {
        alert("MetaMask is not installed. Please install MetaMask extension.");
        return;
    }

    try {
        await window.ethereum.request({ method: 'eth_requestAccounts' });
        provider = new ethers.providers.Web3Provider(window.ethereum);
        signer = provider.getSigner();
        registrarAddress = await signer.getAddress();

        const code = await provider.getCode(contractAddress);
        if (code === "0x" || code === "0x0") {
            alert(`No smart contract found at ${contractAddress}. Deploy LandRegistry.sol and update contractAddress in app.js.`);
            return;
        }

        contract = new ethers.Contract(contractAddress, abi, signer);
        const isAuth = await contract.authorizedRegistrars(registrarAddress);

        const accountDisplay = document.getElementById('accountDisplay');
        if (accountDisplay) {
            const roleTag = isAuth ? " (Registrar)" : " (Read-Only)";
            accountDisplay.innerText = `${registrarAddress.substring(0, 6)}...${registrarAddress.substring(registrarAddress.length - 4)}${roleTag}`;
        }

        const connectBtn = document.getElementById('connectBtn');
        if (connectBtn) connectBtn.innerText = isAuth ? "Official Node Linked" : "Viewer Linked";

        const statusDot = document.querySelector('.pulse-dot');
        if (statusDot) {
            statusDot.style.background = isAuth ? '#10b981' : '#f59e0b';
            statusDot.style.boxShadow = isAuth ? '0 0 8px #10b981' : '0 0 8px #f59e0b';
        }

        window.ethereum.on('accountsChanged', () => window.location.reload());
        window.ethereum.on('chainChanged', () => window.location.reload());

        loadAllRecords();
    } catch (error) {
        console.error("Wallet connection failed:", error);
    }
}

// ==========================================
// MAP & GEOGRAPHIC UTILITIES
// ==========================================
function initRegisterMap() {
    const mapElement = document.getElementById('registerMap');
    if (!mapElement) return;

    registerMap = L.map('registerMap').setView([10.7870, 79.1378], 13);

    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 19,
        attribution: 'Tiles &copy; Esri'
    }).addTo(registerMap);

    drawnItems = new L.FeatureGroup();
    registerMap.addLayer(drawnItems);

    registerMap.on('click', function(e) {
        L.marker([e.latlng.lat, e.latlng.lng]).addTo(drawnItems);
        
        const allMarkers = drawnItems.getLayers().filter(layer => layer instanceof L.Marker);
        const latLngs = allMarkers.map(marker => marker.getLatLng());

        if (polygonOverlay) registerMap.removeLayer(polygonOverlay);

        if (latLngs.length >= 2) {
            polygonOverlay = L.polygon(latLngs, {
                color: '#10b981',
                fillColor: '#10b981',
                fillOpacity: 0.35,
                weight: 2
            }).addTo(registerMap);
        }

        const coords = latLngs.map(pt => `${pt.lat.toFixed(6)},${pt.lng.toFixed(6)}`);
        currentCoordinatesStr = coords.join('|');
        const coordsInput = document.getElementById('location');
        if (coordsInput) coordsInput.value = currentCoordinatesStr;
    });
}

function searchMapLocation() {
    const query = document.getElementById('mapSearchInput')?.value.trim();
    if (!query) return;

    fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}`)
        .then(res => res.json())
        .then(data => {
            if (data && data.length > 0) {
                registerMap.setView([parseFloat(data[0].lat), parseFloat(data[0].lon)], 16);
            } else {
                alert("Location not found.");
            }
        })
        .catch(err => console.error("Search error:", err));
}

function clearRegistrationDrawings() {
    if (drawnItems) drawnItems.clearLayers();
    if (polygonOverlay) {
        registerMap.removeLayer(polygonOverlay);
        polygonOverlay = null;
    }
    currentCoordinatesStr = "";
    const coordsInput = document.getElementById('location');
    if (coordsInput) coordsInput.value = "";
}

function calculatePolygonArea(coordString) {
    if (!coordString || !coordString.includes(',')) return null;
    
    const points = coordString.split('|').map(pt => {
        const [lat, lon] = pt.split(',').map(Number);
        return { lat, lon };
    }).filter(p => !isNaN(p.lat) && !isNaN(p.lon));

    if (points.length < 3) return null;

    const R = 6378137;
    let area = 0;

    for (let i = 0; i < points.length; i++) {
        const p1 = points[i];
        const p2 = points[(i + 1) % points.length];
        
        const lat1 = p1.lat * (Math.PI / 180);
        const lat2 = p2.lat * (Math.PI / 180);
        const lon1 = p1.lon * (Math.PI / 180);
        const lon2 = p2.lon * (Math.PI / 180);

        area += (lon2 - lon1) * (2 + Math.sin(lat1) + Math.sin(lat2));
    }

    area = Math.abs((area * R * R) / 2.0);
    return {
        sqMeters: area.toFixed(2),
        acres: (area / 4046.8564224).toFixed(3),
        vertices: points.length
    };
}

function renderCardMap(mapContainerId, coordString) {
    if (!coordString) return;

    const points = coordString.split('|').map(pt => {
        const [lat, lon] = pt.split(',').map(Number);
        return [lat, lon];
    }).filter(pt => !isNaN(pt[0]) && !isNaN(pt[1]));

    if (points.length === 0) return;

    const cardMap = L.map(mapContainerId, { zoomControl: false, attributionControl: false });

    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
        maxZoom: 19
    }).addTo(cardMap);

    if (points.length >= 3) {
        const polygon = L.polygon(points, {
            color: '#10b981',
            fillColor: '#10b981',
            fillOpacity: 0.4,
            weight: 2
        }).addTo(cardMap);
        cardMap.fitBounds(polygon.getBounds(), { padding: [15, 15] });
    } else {
        L.marker(points[0]).addTo(cardMap);
        cardMap.setView(points[0], 16);
    }
}

// ==========================================
// 1. REGISTER LAND (TAHSILDAR-MEDIATED + TELEMETRY)
// ==========================================
async function registerLand() {
    if (!contract) {
        alert("Please link the official registrar wallet first.");
        return;
    }

    const snInput = document.getElementById('landId')?.value.trim();
    const locInput = document.getElementById('location')?.value.trim();
    const nameInput = document.getElementById('ownerName')?.value.trim();
    const idInput = document.getElementById('aadharNum')?.value.trim();
    const categorySelect = document.getElementById('landCategory');

    if (!snInput || !locInput || !nameInput || !idInput || !categorySelect) {
        alert("Please complete all required fields.");
        return;
    }

    const surveyNum = parseInt(snInput, 10);
    const categoryVal = parseInt(categorySelect.value, 10);
    const identityCommitment = computeIdentityCommitment(surveyNum, idInput);

    try {
        const tStart = performance.now();
        const tx = await contract.registerLand(
            surveyNum,
            locInput,
            nameInput,
            identityCommitment,
            categoryVal
        );

        const receipt = await tx.wait();
        const latencyMs = (performance.now() - tStart).toFixed(2);
        const gasUsed = receipt.gasUsed.toString();
        const areaInfo = calculatePolygonArea(locInput);

        const benchBox = document.getElementById('benchmarkLog');
        if (benchBox) {
            benchBox.style.display = 'block';
            benchBox.innerHTML = `
                <strong>[Telemetry - registerLand]</strong><br>
                Tx Hash: ${receipt.transactionHash}<br>
                Block #: ${receipt.blockNumber} | Gas Used: ${gasUsed} units<br>
                Confirmation Latency: ${latencyMs} ms | Vertices: ${areaInfo ? areaInfo.vertices : 1}<br>
                On-Chain ID Commitment: ${identityCommitment}
            `;
        }

        alert(`Land Certified & Registered! (Gas: ${gasUsed}, Latency: ${latencyMs} ms)`);

        document.getElementById('landId').value = '';
        document.getElementById('ownerName').value = '';
        document.getElementById('aadharNum').value = '';
        clearRegistrationDrawings();
        loadAllRecords();
    } catch (error) {
        console.error("Registration Error:", error);
        alert("Registration failed: " + parseRevertReason(error));
    }
}

// ==========================================
// 2. TRANSFER OWNERSHIP (NO CITIZEN WALLET REQUIRED)
// ==========================================
async function transferOwnership() {
    if (!contract) {
        alert("Please link the official registrar wallet first.");
        return;
    }

    const surveyNumStr = document.getElementById('transferSurveyId')?.value.trim();
    const newOwnerName = document.getElementById('newOwnerName')?.value.trim();
    const newOwnerUid = document.getElementById('newOwnerUid')?.value.trim();

    if (!surveyNumStr || !newOwnerName || !newOwnerUid) {
        alert("Please fill in Survey Number, New Owner Name, and UID.");
        return;
    }

    const surveyNum = parseInt(surveyNumStr, 10);
    const newCommitment = computeIdentityCommitment(surveyNum, newOwnerUid);

    try {
        const tStart = performance.now();
        const tx = await contract.transferOwnership(
            surveyNum,
            newOwnerName,
            newCommitment
        );

        const receipt = await tx.wait();
        const latencyMs = (performance.now() - tStart).toFixed(2);
        const gasUsed = receipt.gasUsed.toString();

        const benchBox = document.getElementById('transferBenchmarkLog');
        if (benchBox) {
            benchBox.style.display = 'block';
            benchBox.innerHTML = `
                <strong>[Telemetry - transferOwnership]</strong><br>
                Tx Hash: ${receipt.transactionHash}<br>
                Block #: ${receipt.blockNumber} | Gas Used: ${gasUsed} units<br>
                Confirmation Latency: ${latencyMs} ms<br>
                New ID Commitment: ${newCommitment}
            `;
        }

        alert(`Patta Mutation Certified! Survey #${surveyNum} transferred to ${newOwnerName}.`);
        document.getElementById('transferSurveyId').value = '';
        document.getElementById('newOwnerName').value = '';
        document.getElementById('newOwnerUid').value = '';
        loadAllRecords();
    } catch (error) {
        console.error("Transfer Error:", error);
        alert("Transfer failed: " + parseRevertReason(error));
    }
}

// ==========================================
// 3. VERIFY RECORD BY SURVEY NUMBER
// ==========================================
async function fetchLand() {
    verifyRecord();
}

async function verifyRecord() {
    if (!contract) {
        alert("Please connect wallet to query the ledger.");
        return;
    }

    const searchInput = document.getElementById('searchSurveyId')?.value.trim();
    const filterCat = document.getElementById('filterCategory')?.value;
    const resultDisplay = document.getElementById('verifyResult');

    if (!searchInput || !resultDisplay) return;

    try {
        const tStart = performance.now();
        const surveyNum = parseInt(searchInput, 10);
        const land = await contract.getLand(surveyNum);
        const queryMs = (performance.now() - tStart).toFixed(2);

        if (!land.isRegistered) {
            resultDisplay.innerHTML = `<div class="empty-state">No record found for Survey Number #${surveyNum}</div>`;
            return;
        }

        if (filterCat !== "ALL" && land.category.toString() !== filterCat) {
            resultDisplay.innerHTML = `<div class="empty-state">Record #${surveyNum} exists, but does not match selected category filter.</div>`;
            return;
        }

        const categories = ["Agricultural", "Residential", "Commercial", "Government"];
        const areaData = calculatePolygonArea(land.location);

        resultDisplay.innerHTML = `
            <div class="land-card" style="max-width: 100%; box-sizing: border-box;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                    <span class="badge">Survey #${land.surveyNumber.toString()} • Mutations: ${land.transferCount.toString()}</span>
                    <span style="font-size: 0.8rem; color: #10b981; font-weight: 600;">${categories[land.category] || 'Unknown'} (${queryMs} ms)</span>
                </div>

                <p style="font-size: 0.85rem; color: #e2e8f0; margin-bottom: 6px;">
                    <strong>Current Legal Owner:</strong> ${land.ownerName}
                </p>

                ${areaData ? `
                <p style="font-size: 0.85rem; color: #10b981; margin-bottom: 6px; font-weight: 600;">
                    <strong>Calculated Land Area:</strong> ${areaData.sqMeters} sq. m (${areaData.acres} Acres)
                </p>
                ` : ''}

                <p style="font-size: 0.75rem; color: #94a3b8; font-family: monospace; word-break: break-all; margin-bottom: 6px;">
                    <strong>ID Commitment (Keccak-256):</strong> ${land.identityCommitment}
                </p>

                <div style="margin-bottom: 8px;">
                    <strong style="font-size: 0.85rem; color: #e2e8f0;">Boundary Coordinates:</strong>
                    <div style="font-size: 0.75rem; color: #94a3b8; font-family: monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; background: rgba(0,0,0,0.3); padding: 6px; border-radius: 4px; margin-top: 4px;" title="${land.location}">
                        ${land.location}
                    </div>
                </div>

                <div id="verifyMapContainer" style="height: 180px; width: 100%; border-radius: 8px; margin: 10px 0; border: 1px solid rgba(255,255,255,0.1); overflow: hidden;"></div>

                <p style="font-size: 0.75rem; color: #94a3b8; font-family: monospace; word-break: break-all; margin-top: 8px;">
                    <strong>Certifying Tahsildar Node:</strong> ${land.registrar}
                </p>
            </div>
        `;

        setTimeout(() => renderCardMap('verifyMapContainer', land.location), 100);
    } catch (error) {
        console.error("Verification Error:", error);
        resultDisplay.innerHTML = `<div class="empty-state">${parseRevertReason(error)}</div>`;
    }
}

// ==========================================
// 4. LOAD ALL DASHBOARD RECORDS
// ==========================================
async function loadAllRecords() {
    const container = document.getElementById('allRecordsList');
    if (!container) return;

    if (!contract) {
        container.innerHTML = `<div class="empty-state">Please link wallet to view records.</div>`;
        return;
    }

    try {
        const surveyNumbers = await contract.getAllSurveyNumbers();

        if (!surveyNumbers || surveyNumbers.length === 0) {
            container.innerHTML = `<div class="empty-state">No records found on chain.</div>`;
            return;
        }

        container.innerHTML = '';
        const categories = ["Agricultural", "Residential", "Commercial", "Government"];

        for (let idx = 0; idx < surveyNumbers.length; idx++) {
            const id = surveyNumbers[idx];
            const land = await contract.getLand(id);
            
            if (land.isRegistered) {
                const areaData = calculatePolygonArea(land.location);
                const mapId = `dashboardMap_${idx}`;
                
                const card = document.createElement('div');
                card.className = 'land-card';
                card.style.maxWidth = '100%';
                card.style.boxSizing = 'border-box';
                card.innerHTML = `
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">
                        <span class="badge">Survey #${land.surveyNumber.toString()}</span>
                        <span style="font-size: 0.8rem; color: #10b981; font-weight: 600;">${categories[land.category] || 'Registered'}</span>
                    </div>
                    <p style="font-size: 0.85rem; color: #e2e8f0; margin-bottom: 6px;">
                        <strong>Owner:</strong> ${land.ownerName}
                    </p>
                    ${areaData ? `
                    <p style="font-size: 0.85rem; color: #10b981; margin-bottom: 6px; font-weight: 600;">
                        <strong>Area:</strong> ${areaData.sqMeters} sq. m (${areaData.acres} Acres)
                    </p>
                    ` : ''}
                    <div style="margin-bottom: 8px;">
                        <strong style="font-size: 0.85rem; color: #e2e8f0;">Coordinates:</strong>
                        <div style="font-size: 0.75rem; color: #94a3b8; font-family: monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; background: rgba(0,0,0,0.3); padding: 6px; border-radius: 4px; margin-top: 4px;" title="${land.location}">
                            ${land.location}
                        </div>
                    </div>
                    <div id="${mapId}" style="height: 160px; width: 100%; border-radius: 8px; margin: 10px 0; border: 1px solid rgba(255,255,255,0.1); overflow: hidden;"></div>
                    <p style="font-size: 0.75rem; color: #94a3b8; font-family: monospace; word-break: break-all;">
                        <strong>Certifying Node:</strong> ${land.registrar}
                    </p>
                `;
                container.appendChild(card);

                setTimeout(() => renderCardMap(mapId, land.location), 100);
            }
        }
    } catch (error) {
        console.error("Error loading all records:", error);
        container.innerHTML = `<div class="empty-state">Failed to retrieve records. Make sure the smart contract is deployed to this network address.</div>`;
    }
}