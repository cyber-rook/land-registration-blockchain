// ==========================================
// CONFIGURATION & CONTRACT INITIALIZATION
// ==========================================
// Replace with your deployed contract address from "npx hardhat run scripts/deploy.js --network localhost"
let contractAddress = "0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512"; 

const abi = [
    "function registerLand(uint256 _surveyNumber, string memory _location, string memory _ownerName, string memory _idNumber, uint8 _category) public",
    "function getLand(uint256 _surveyNumber) public view returns (uint256 surveyNumber, string memory location, string memory ownerName, string memory idNumber, address owner, bool isRegistered, bool isForSale, uint256 price, uint8 category)",
    "function getAllSurveyNumbers() public view returns (uint256[] memory)",
    "function transferOwnership(uint256 _surveyNumber, address _newOwner) public"
];

let provider;
let signer;
let contract;
let userAddress;

// Leaflet Map State for Registration
let registerMap, drawnItems;
let polygonOverlay = null;
let currentCoordinatesStr = "";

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
    const regSection = document.getElementById('registerSection');
    const searchSection = document.getElementById('searchSection');
    const gallerySection = document.getElementById('gallerySection');
    
    const btnReg = document.getElementById('btn-register');
    const btnSearch = document.getElementById('btn-search');
    const btnGallery = document.getElementById('btn-gallery');
    const title = document.getElementById('sectionTitle');

    [regSection, searchSection, gallerySection].forEach(s => s?.classList.add('hidden'));
    [btnReg, btnSearch, btnGallery].forEach(b => b?.classList.remove('active'));

    if (sectionName === 'register') {
        regSection?.classList.remove('hidden');
        btnReg?.classList.add('active');
        if (title) title.innerText = "Land Registration";
    } else if (sectionName === 'search') {
        searchSection?.classList.remove('hidden');
        btnSearch?.classList.add('active');
        if (title) title.innerText = "Verify Ownership Records";
    } else if (sectionName === 'gallery') {
        gallerySection?.classList.remove('hidden');
        btnGallery?.classList.add('active');
        if (title) title.innerText = "Registry Dashboard";
        loadAllRecords();
    }
}

// ==========================================
// WALLET CONNECTION & CONTRACT VERIFICATION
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
        userAddress = await signer.getAddress();

        // Check if user is using default wallet address as contract
        if (contractAddress.toLowerCase() === "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266".toLowerCase()) {
            const userEntered = prompt("Enter your deployed contract address:");
            if (userEntered && userEntered.startsWith("0x")) {
                contractAddress = userEntered.trim();
            }
        }

        // Check if bytecode exists at address
        const code = await provider.getCode(contractAddress);
        if (code === "0x" || code === "0x0") {
            alert(`No smart contract found at ${contractAddress}. Please deploy your contract and update contractAddress in app.js.`);
            return;
        }

        contract = new ethers.Contract(contractAddress, abi, signer);

        const accountDisplay = document.getElementById('accountDisplay');
        if (accountDisplay) {
            accountDisplay.innerText = `${userAddress.substring(0, 6)}...${userAddress.substring(userAddress.length - 4)}`;
        }

        const connectBtn = document.getElementById('connectBtn');
        if (connectBtn) {
            connectBtn.innerText = "Wallet Linked";
        }

        const statusDot = document.querySelector('.pulse-dot');
        if (statusDot) {
            statusDot.style.background = '#10b981';
            statusDot.style.boxShadow = '0 0 8px #10b981';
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

        if (polygonOverlay) {
            registerMap.removeLayer(polygonOverlay);
        }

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
        if (coordsInput) {
            coordsInput.value = currentCoordinatesStr;
        }
    });
}

function searchMapLocation() {
    const query = document.getElementById('mapSearchInput')?.value.trim();
    if (!query) return;

    fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}`)
        .then(res => res.json())
        .then(data => {
            if (data && data.length > 0) {
                const lat = parseFloat(data[0].lat);
                const lon = parseFloat(data[0].lon);
                registerMap.setView([lat, lon], 16);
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

// Calculate land area using Gauss's area formula for spherical projection
function calculatePolygonArea(coordString) {
    if (!coordString || !coordString.includes(',')) return null;
    
    const points = coordString.split('|').map(pt => {
        const [lat, lon] = pt.split(',').map(Number);
        return { lat, lon };
    }).filter(p => !isNaN(p.lat) && !isNaN(p.lon));

    if (points.length < 3) return null;

    const R = 6378137; // Earth's mean radius in meters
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
    const acres = area / 4046.8564224;

    return {
        sqMeters: area.toFixed(2),
        acres: acres.toFixed(3)
    };
}

// Render embedded map preview inside card
function renderCardMap(mapContainerId, coordString) {
    if (!coordString) return;

    const points = coordString.split('|').map(pt => {
        const [lat, lon] = pt.split(',').map(Number);
        return [lat, lon];
    }).filter(pt => !isNaN(pt[0]) && !isNaN(pt[1]));

    if (points.length === 0) return;

    const cardMap = L.map(mapContainerId, {
        zoomControl: false,
        attributionControl: false
    });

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
// SMART CONTRACT TRANSACTIONS & QUERIES
// ==========================================

// 1. REGISTER LAND
async function registerLand() {
    if (!contract) {
        alert("Please connect your wallet first and ensure contract is deployed.");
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

    try {
        const tx = await contract.registerLand(
            surveyNum,
            locInput,
            nameInput,
            idInput,
            categoryVal
        );

        alert("Transaction submitted! Waiting for block confirmation...");
        await tx.wait();
        alert("Land Registered Successfully!");

        document.getElementById('landId').value = '';
        document.getElementById('ownerName').value = '';
        document.getElementById('aadharNum').value = '';
        clearRegistrationDrawings();

        loadAllRecords();
    } catch (error) {
        console.error("Registration Error:", error);
        if (error.code === "CALL_EXCEPTION") {
            alert("Transaction Reverted: Target address is not a contract or function call failed.");
        } else {
            alert("Registration failed. See console for details.");
        }
    }
}

// 2. VERIFY RECORD BY SURVEY NUMBER
async function fetchLand() {
    verifyRecord();
}

async function verifyRecord() {
    if (!contract) {
        alert("Please connect your wallet first.");
        return;
    }

    const searchInput = document.getElementById('searchSurveyId')?.value.trim();
    const filterCat = document.getElementById('filterCategory')?.value;
    const resultDisplay = document.getElementById('verifyResult');

    if (!searchInput || !resultDisplay) return;

    try {
        const surveyNum = parseInt(searchInput, 10);
        const land = await contract.getLand(surveyNum);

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
                    <span class="badge">Survey #${land.surveyNumber.toString()}</span>
                    <span style="font-size: 0.8rem; color: #10b981; font-weight: 600;">${categories[land.category] || 'Unknown'}</span>
                </div>

                <p style="font-size: 0.85rem; color: #e2e8f0; margin-bottom: 6px;">
                    <strong>Owner Name:</strong> ${land.ownerName}
                </p>

                ${areaData ? `
                <p style="font-size: 0.85rem; color: #10b981; margin-bottom: 6px; font-weight: 600;">
                    <strong>Calculated Land Area:</strong> ${areaData.sqMeters} sq. m (${areaData.acres} Acres)
                </p>
                ` : ''}

                <div style="margin-bottom: 8px;">
                    <strong style="font-size: 0.85rem; color: #e2e8f0;">Boundary Coordinates:</strong>
                    <div style="font-size: 0.75rem; color: #94a3b8; font-family: monospace; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; background: rgba(0,0,0,0.3); padding: 6px; border-radius: 4px; margin-top: 4px;" title="${land.location}">
                        ${land.location}
                    </div>
                </div>

                <div id="verifyMapContainer" style="height: 180px; width: 100%; border-radius: 8px; margin: 10px 0; border: 1px solid rgba(255,255,255,0.1); overflow: hidden;"></div>

                <p style="font-size: 0.75rem; color: #94a3b8; font-family: monospace; word-break: break-all; margin-top: 8px;">
                    <strong>Owner Address:</strong> ${land.owner}
                </p>
            </div>
        `;

        // Render embedded satellite map
        setTimeout(() => {
            renderCardMap('verifyMapContainer', land.location);
        }, 100);

    } catch (error) {
        console.error("Verification Error:", error);
        resultDisplay.innerHTML = `<div class="empty-state">Error fetching record. Ensure contract address is correct.</div>`;
    }
}

// 3. LOAD ALL DASHBOARD RECORDS
async function loadAllRecords() {
    const container = document.getElementById('allRecordsList');
    if (!container) return;

    if (!contract) {
        container.innerHTML = `<div class="empty-state">Please connect your wallet to view records.</div>`;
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
                        <strong>Address:</strong> ${land.owner}
                    </p>
                `;
                container.appendChild(card);

                setTimeout(() => {
                    renderCardMap(mapId, land.location);
                }, 100);
            }
        }
    } catch (error) {
        console.error("Error loading all records:", error);
        container.innerHTML = `<div class="empty-state">Failed to retrieve records. Make sure the smart contract is deployed to this network address.</div>`;
    }
}