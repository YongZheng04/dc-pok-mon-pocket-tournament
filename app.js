    const WEB_APP_URL = 'https://script.google.com/macros/s/AKfycbz0C89cPn7Gq49gHGVUQ7FPY0In87wtCuXNyLROcGdsPS_z81ucsOFYxm0AXqGuM3Iq0g/exec';
    let data = [];
    let currentPage = 1;
    let currentDetailsPage = 1;
    const entriesPerPage = 10;
    const detailsPerPage = 10;
    let currentPlayers = [];
    let filteredPlayers = [];
    let isInitialLoad = true; // Flag to track initial load

    function debugLog(message) {
        console.log(`[DEBUG ${new Date().toLocaleString()} +08] ${message}`);
    }

    function normalizeDate(dateStr) {
        if (!dateStr) return '';
        const date = new Date(dateStr);
        if (isNaN(date)) return '';
        date.setHours(date.getHours() + 8); // Adjust for Malaysia's UTC+08:00 offset
        return date.toISOString().split('T')[0];
    }

    async function loadData() {
        if (isInitialLoad) {
            const loadingOverlay = document.getElementById('loadingOverlay');
            loadingOverlay.classList.remove('hidden'); // Show loading icon only on initial load
        }
        const maxRetries = 3;
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                const response = await fetch(WEB_APP_URL);
                if (!response.ok) throw new Error(`HTTP ${response.status}: ${response.statusText} - ${WEB_APP_URL}`);
                const jsonData = await response.json();
                debugLog(`Raw JSON data: ${JSON.stringify(jsonData).substring(0, 200)}...`);
                data = jsonData.map(entry => {
                    entry.achievements = {
                        'P.Streak': entry['P.Streak'] === 'TRUE' || entry['P.Streak'] === true,
                        'P.Participant': entry['P.Participant'] === 'TRUE' || entry['P.Participant'] === true,
                        '1st': entry['1st'] === 'TRUE' || entry['1st'] === true,
                        '2nd': entry['2nd'] === 'TRUE' || entry['2nd'] === true,
                        '3rd': entry['3rd'] === 'TRUE' || entry['3rd'] === true,
                        'B.Challenge': entry['B.Challenge'] === 'TRUE' || entry['B.Challenge'] === true,
                        'S.Challenge': entry['S.Challenge'] === 'TRUE' || entry['S.Challenge'] === true,
                        'Shared': entry['Shared'] === 'TRUE' || entry['Shared'] === true,
                        'No s.s.': entry['No s.s.'] === 'TRUE' || entry['No s.s.'] === true,
                        'Penalty': entry['Penalty'] === 'TRUE' || entry['Penalty'] === true,
                    };
                    if (entry.items) {
                        try { entry.items = JSON.parse(entry.items || '[]'); } catch (e) { entry.items = []; }
                    }
                    entry.date = normalizeDate(entry.date);
                    entry.isRedemption = entry.isRedemption === 'TRUE' || entry.isRedemption === true;
                    entry.points = Number(entry.points) || 0;
                    return entry;
                });
                debugLog(`Loaded data from Web App: ${data.length} entries`);
                if (isInitialLoad) {
                    const loadingOverlay = document.getElementById('loadingOverlay');
                    loadingOverlay.classList.add('hidden'); // Hide after initial load
                    isInitialLoad = false; // Set flag to false after first load
                }
                renderLeaderboard();
                updateFilteredPlayers();
                populateDateSelect();
                populatePlayerSelect();
                break; // Exit loop on success
            } catch (error) {
                debugLog(`Attempt ${attempt} failed: ${error.message}`);
                if (attempt === maxRetries) {
                    debugLog(`Max retries reached, failed to load data: ${error.message}`);
                    alert('Failed to load data after multiple attempts. Please check the Web App URL or your internet connection.');
                    data = [];
                    renderLeaderboard();
                    if (isInitialLoad) {
                        const loadingOverlay = document.getElementById('loadingOverlay');
                        loadingOverlay.classList.add('hidden'); // Hide on error during initial load
                        isInitialLoad = false;
                    }
                } else {
                    await new Promise(resolve => setTimeout(resolve, 2000));
                }
            }
        }
    }

    function backToHome() {
        hideAll();
        document.getElementById('homePage').classList.remove('hidden');
        document.getElementById('playerDetails').classList.add('hidden');
        document.getElementById('leaderboardSearch').value = '';
        currentPage = 1;
        renderLeaderboard();
    }

    function showPlayerView() {
        debugLog('showPlayerView triggered');
        hideAll();
        document.getElementById('playerView').classList.remove('hidden');
        setTimeout(() => document.getElementById('playerView').classList.add('fade-in'), 10);
        document.getElementById('playerDetails').classList.add('hidden');
        document.getElementById('leaderboardSearch').value = '';
        currentPage = 1;
        renderLeaderboard();
    }

    function showOverview() {
        debugLog('Showing overview');
        hideAll();
        const totalPoints = data.reduce((sum, entry) => sum + (entry.points || 0), 0);
        const tournamentCount = [...new Set(data.map(entry => entry.date))].length;
        const averagePoints = tournamentCount > 0 ? Math.round(totalPoints / tournamentCount) : 0;
        const players = {};
        data.forEach(entry => {
            const playerLower = entry.player.toLowerCase();
            if (!players[playerLower]) players[playerLower] = { name: entry.player, total: 0 };
            players[playerLower].total += (entry.points || 0);
        });
        const topPlayers = Object.values(players).sort((a, b) => b.total - a.total).slice(0, 5);
        const pointsByType = {
            '1st': data.filter(e => e.achievements['1st']).reduce((sum, e) => sum + (e.points || 0), 0),
            'Redemptions': data.filter(e => e.isRedemption).reduce((sum, e) => sum + (e.points || 0), 0),
            'Other': totalPoints - (data.filter(e => e.achievements['1st']).reduce((sum, e) => sum + (e.points || 0), 0) + data.filter(e => e.isRedemption).reduce((sum, e) => sum + (e.points || 0), 0))
        };
        const totalSpent = data.filter(e => e.isRedemption).reduce((sum, entry) => sum + (entry.points || 0), 0);
        const itemCounts = {};
        data.filter(e => e.isRedemption && e.items).forEach(entry => {
            entry.items.forEach(item => {
                itemCounts[item.name] = (itemCounts[item.name] || 0) + (item.quantity || 1);
            });
        });
        const mostPopularItem = Object.entries(itemCounts).reduce((a, b) => a[1] > b[1] ? a : b, [null, 0])[0] || 'None';
        const remainingPoints = totalPoints - Math.abs(totalSpent);
        const latestDate = [...new Set(data.map(entry => entry.date))].sort().pop() || '';
        const latestWinner = getTournamentWinner(latestDate);
        const latestTotalPoints = getTournamentTotalPoints(latestDate);
        const achievementSpotlight = getPlayerWithMost('P.Streak');
        const achievementCount = getPlayerAchievementCount(achievementSpotlight, 'P.Streak');

        document.getElementById('overviewView').innerHTML = `
            <h2>Overview</h2>
            <div id="tournamentStats" class="pokemon-leaderboard">
                <h3>Tournament Summary Dashboard</h3>
                <table>
                    <tr><th>Category</th><th>Value</th></tr>
                    <tr><td>Total Points</td><td>${totalPoints}</td></tr>
                    <tr><td>Tournaments Held</td><td>${tournamentCount}</td></tr>
                    <tr><td>Average Points</td><td>${averagePoints}</td></tr>
                </table>
            </div>
            <div id="topPerformers" class="pokemon-leaderboard">
                <h3>Top Performers Leaderboard</h3>
                <table>
                    <tr><th>Rank</th><th>Player</th><th>Points</th><th>Rank Title</th></tr>
                    ${topPlayers.map((p, i) => `<tr><td>${i + 1}</td><td>${p.name}</td><td>${p.total}</td><td>${getTrainerRank(p.total)}</td></tr>`).join('')}
                </table>
            </div>
            <div id="pointsDistribution" class="pokemon-leaderboard">
                <h3>Points Distribution Breakdown</h3>
                <table>
                    <tr><th>Category</th><th>Points</th></tr>
                    <tr><td>1st Place</td><td>${pointsByType['1st']}</td></tr>
                    <tr><td>Redemptions</td><td>${pointsByType['Redemptions']}</td></tr>
                    <tr><td>Other</td><td>${pointsByType['Other']}</td></tr>
                </table>
            </div>
            <div id="pokeMart" class="pokemon-leaderboard">
                <h3>Poké Mart Spending Overview</h3>
                <table>
                    <tr><th>Category</th><th>Value</th></tr>
                    <tr><td>Points Spent</td><td>${totalSpent}</td></tr>
                    <tr><td>Popular Item</td><td>${mostPopularItem}</td></tr>
                    <tr><td>Remaining Points</td><td>${remainingPoints} <progress value="${Math.abs(totalSpent)}" max="${totalPoints}"></progress></td></tr>
                </table>
            </div>
            <div id="recentHighlights" class="pokemon-leaderboard">
                <h3>Recent Tournament Highlights</h3>
                <table>
                    <tr><th>Category</th><th>Value</th></tr>
                    <tr><td>Latest Date</td><td>${new Date(latestDate).toLocaleDateString('en-US', { day: '2-digit', month: 'long', year: 'numeric' }) || 'N/A'}</td></tr>
                    <tr><td>Winner</td><td>${latestWinner || 'N/A'}</td></tr>
                    <tr><td>Total Points</td><td>${latestTotalPoints || 0}</td></tr>
                </table>
            </div>
            <div id="achievementSpotlight" class="pokemon-leaderboard">
                <h3>Achievement Spotlight</h3>
                <table>
                    <tr><th>Player</th><th>Achievement</th><th>Count</th></tr>
                    <tr><td>${achievementSpotlight || 'N/A'}</td><td>P.Streak</td><td>${achievementCount || 0}</td></tr>
                </table>
            </div>
            <button class="back-button game-btn" onclick="backToHome()">Back to Home</button>
        `;
        document.getElementById('overviewView').classList.remove('hidden');
        setTimeout(() => document.getElementById('overviewView').classList.add('fade-in'), 10);
    }

    function getTournamentWinner(date) {
        const entries = data.filter(e => e.date === date && !e.isRedemption);
        const players = {};
        entries.forEach(entry => {
            const playerLower = entry.player.toLowerCase();
            if (!players[playerLower]) players[playerLower] = { name: entry.player, total: 0 };
            players[playerLower].total += (entry.points || 0);
        });
        return Object.values(players).sort((a, b) => b.total - a.total)[0]?.name || null;
    }

    function generateFunFact() {
        if (!data || data.length === 0) {
            document.getElementById('funFactText').innerHTML = `<h3>Troll Pokémon Note</h3><p>No data available yet—check back after the tournament starts! 😄</p>`;
            return;
        }
        if (!currentPlayers || currentPlayers.length === 0) {
            renderLeaderboard();
        }
        const trollFacts = [
            `Behold the Pokémon Master ${getPlayerWithMost('1st') || 'N/A'} with ${getPlayerAchievementCount(getPlayerWithMost('1st') || '', '1st') || 0} epic 1st wins—bow to the champ! 😂`,
            `Richest trainer ${currentPlayers[0]?.name || 'N/A'} hoards ${currentPlayers[0]?.total || 0} points—time to raid their Poké Bank! 💰😱`,
            `This tournament raked in ${data.reduce((sum, e) => sum + (e.points || 0), 0)} points—someone’s printing Poké Dollars! 💸😂`,
            `Clumsy ${getPlayerWithMost('No s.s.') || 'N/A'} forgot to save ${getPlayerAchievementCount(getPlayerWithMost('No s.s.') || '', 'No s.s.') || 0} times—Game Over! 😅`,
            `Streak king ${getPlayerWithMost('P.Streak') || 'N/A'} nailed ${getPlayerAchievementCount(getPlayerWithMost('P.Streak') || '', 'P.Streak') || 0} P.Streaks—unstoppable! 🔥🤣`,
            `Challenge Master ${getPlayerWithMostChallenges() || 'N/A'} conquered ${getPlayerChallengeCount(getPlayerWithMostChallenges() || '') || 0} challenges (B + S)—legend status! ⚔️😎`,
            `Penalty prone ${getPlayerWithMost('Penalty') || 'N/A'} tripped ${getPlayerAchievementCount(getPlayerWithMost('Penalty') || '', 'Penalty') || 0} times—watch your step! 🚶‍♂️😂`
        ];
        document.getElementById('funFactText').innerHTML = `<h3>Troll Pokémon Note</h3><p>${trollFacts[Math.floor(Math.random() * trollFacts.length)]}</p>`;
    }

    function showPlayerComparison() {
        debugLog('Showing player comparison');
        hideAll();
        comparePlayers();
        document.getElementById('playerComparisonView').classList.remove('hidden');
        setTimeout(() => document.getElementById('playerComparisonView').classList.add('fade-in'), 10);
    }

    function showTournamentHistory() {
        debugLog('Showing tournament history');
        hideAll();
        document.getElementById('historyTimeline').innerHTML = '';
        document.getElementById('tournamentHistoryView').classList.remove('hidden');
        setTimeout(() => document.getElementById('tournamentHistoryView').classList.add('fade-in'), 10);
    }

    function showFunFact() {
        debugLog('Showing fun fact');
        hideAll();
        generateFunFact();
        document.getElementById('funFactView').classList.remove('hidden');
        setTimeout(() => document.getElementById('funFactView').classList.add('fade-in'), 10);
    }

    function hideAll() {
        document.querySelectorAll('.section:not(.hidden)').forEach(el => {
            el.classList.add('fade-out');
            setTimeout(() => {
                el.classList.add('hidden');
                el.classList.remove('fade-out', 'fade-in');
            }, 300);
        });
    }

    function renderLeaderboard() {
        debugLog(`Rendering leaderboard, data length: ${data.length}`);
        const searchTerm = document.getElementById('leaderboardSearch').value.trim().toLowerCase();
        const players = {};
        data.filter(e => !e.isRedemption).forEach(entry => {
            const playerLower = entry.player.toLowerCase();
            if (!players[playerLower]) players[playerLower] = { name: entry.player, total: 0 };
            players[playerLower].total += (entry.points || 0);
        });
        data.filter(e => e.isRedemption).forEach(entry => {
            const playerLower = entry.player.toLowerCase();
            if (!players[playerLower]) players[playerLower] = { name: entry.player, total: 0 };
            players[playerLower].total += (entry.points || 0);
        });
        currentPlayers = Object.values(players).sort((a, b) => b.total - a.total);
        if (searchTerm) currentPlayers = currentPlayers.filter(p => p.name.toLowerCase().includes(searchTerm));
        const totalPages = Math.ceil(currentPlayers.length / entriesPerPage);
        const start = (currentPage - 1) * entriesPerPage;
        const end = start + entriesPerPage;
        const paginatedPlayers = currentPlayers.slice(start, end);
        const tbody = document.getElementById('leaderboardTable').querySelector('tbody');
        tbody.innerHTML = '';
        if (paginatedPlayers.length === 0) {
            const tr = document.createElement('tr');
            tr.innerHTML = '<td colspan="3">No players found.</td>';
            tbody.appendChild(tr);
        } else {
            paginatedPlayers.forEach((p, index) => {
                const globalIndex = start + index + 1;
                const tr = document.createElement('tr');
                tr.innerHTML = `<td>${globalIndex}</td><td><a href="#" onclick="showPlayerDetails('${p.name}', 1)">${p.name}</a></td><td>${p.total}</td>`;
                tbody.appendChild(tr);
            });
        }
        document.getElementById('pageInfo').textContent = `Page ${currentPage} of ${totalPages || 1}`;
        document.getElementById('firstPage').disabled = currentPage === 1;
        document.getElementById('prevPage').disabled = currentPage === 1;
        document.getElementById('nextPage').disabled = currentPage === totalPages || totalPages === 0;
        document.getElementById('lastPage').disabled = currentPage === totalPages || totalPages === 0;
    }

    function filterLeaderboard() {
        currentPage = 1;
        renderLeaderboard();
    }

    function showPlayerDetails(player, page = 1) {
        debugLog(`Showing details for player: ${player}, page: ${page}`);
        currentDetailsPage = page;
        document.getElementById('playerDetailsName').textContent = `${player} Details`;
        const entries = data.filter(e => e.player.toLowerCase() === player.toLowerCase()).sort((a, b) => new Date(b.date) - new Date(a.date));
        const totalPages = Math.ceil(entries.length / detailsPerPage);
        const start = (currentDetailsPage - 1) * detailsPerPage;
        const end = start + detailsPerPage;
        const paginatedEntries = entries.slice(start, end);
        const tbody = document.getElementById('detailsTable').querySelector('tbody');
        tbody.innerHTML = '';
        const playerStats = { totalPoints: 0, achievements: { '1st': 0, '2nd': 0, '3rd': 0, 'B.Challenge': 0, 'S.Challenge': 0, 'P.Streak': 0, 'P.Participant': 0, 'Shared': 0, 'No s.s.': 0, 'Penalty': 0 } };
        entries.forEach(entry => { playerStats.totalPoints += entry.points || 0; for (let ach in playerStats.achievements) if (entry.achievements[ach]) playerStats.achievements[ach]++; });
        const profileCard = document.getElementById('playerProfileCard');
        profileCard.innerHTML = `<div class="pokemon-card-content"><h4>${player}'s Profile</h4><p>Total Points: ${playerStats.totalPoints}</p><p>Achievements: 1st x${playerStats.achievements['1st']}, 2nd x${playerStats.achievements['2nd']}, 3rd x${playerStats.achievements['3rd']}</p><p>B.Challenge x${playerStats.achievements['B.Challenge']}, S.Challenge x${playerStats.achievements['S.Challenge']}</p><p>P.Streak x${playerStats.achievements['P.Streak']}, Participant x${playerStats.achievements['P.Participant']}</p></div>`;
        if (paginatedEntries.length === 0) {
            const tr = document.createElement('tr');
            tr.innerHTML = '<td colspan="13">No entries found for this player.</td>';
            tbody.appendChild(tr);
        } else {
            paginatedEntries.forEach(entry => {
                const tr = document.createElement('tr');
                tr.innerHTML = `<td>${normalizeDate(entry.date)}</td><td>${entry.achievements['P.Streak'] ? 'O' : 'X'}</td><td>${entry.achievements['P.Participant'] ? 'O' : 'X'}</td><td>${entry.achievements['1st'] ? 'O' : 'X'}</td><td>${entry.achievements['2nd'] ? 'O' : 'X'}</td><td>${entry.achievements['3rd'] ? 'O' : 'X'}</td><td>${entry.achievements['B.Challenge'] ? 'O' : 'X'}</td><td>${entry.achievements['S.Challenge'] ? 'O' : 'X'}</td><td>${entry.achievements['Shared'] ? 'O' : 'X'}</td><td>${entry.achievements['No s.s.'] ? 'O' : 'X'}</td><td>${entry.achievements['Penalty'] ? 'O' : 'X'}</td><td>${entry.isRedemption ? (entry.items || []).map(item => `${item.name} (x${item.quantity || 1})`).join('<br>') : '-'}</td><td>${entry.points}</td>`;
                tbody.appendChild(tr);
            });
        }
        document.getElementById('detailsPageInfo').textContent = `Page ${currentDetailsPage} of ${totalPages || 1}`;
        document.getElementById('firstDetailsPage').disabled = currentDetailsPage === 1;
        document.getElementById('prevDetailsPage').disabled = currentDetailsPage === 1;
        document.getElementById('nextDetailsPage').disabled = currentDetailsPage === totalPages || totalPages === 0;
        document.getElementById('lastDetailsPage').disabled = currentDetailsPage === totalPages || totalPages === 0;
        document.getElementById('playerDetails').classList.remove('hidden');
        setTimeout(() => document.getElementById('playerDetails').classList.add('fade-in'), 10);
    }

    function changePage(direction) {
        const totalPages = Math.ceil(currentPlayers.length / entriesPerPage);
        if (direction === 0) currentPage = 1;
        else if (direction === 999) currentPage = totalPages || 1;
        else currentPage += direction;
        currentPage = Math.max(1, Math.min(currentPage, totalPages || 1));
        renderLeaderboard();
    }

    function changeDetailsPage(direction) {
        const player = document.getElementById('playerDetailsName').textContent.replace(' Details', '');
        const entries = data.filter(e => e.player.toLowerCase() === player.toLowerCase());
        const totalPages = Math.ceil(entries.length / detailsPerPage);
        if (direction === 0) currentDetailsPage = 1;
        else if (direction === 999) currentDetailsPage = totalPages || 1;
        else currentDetailsPage += direction;
        currentDetailsPage = Math.max(1, Math.min(currentDetailsPage, totalPages || 1));
        showPlayerDetails(player, currentDetailsPage);
    }

    function backToLeaderboard() {
        document.getElementById('playerDetails').classList.add('fade-out');
        setTimeout(() => {
            document.getElementById('playerDetails').classList.add('hidden');
            document.getElementById('playerDetails').classList.remove('fade-out', 'fade-in');
            renderLeaderboard();
        }, 300);
    }

    function getTrainerRank(points) {
        if (points < 500) return 'Newbie';
        if (points < 1000) return 'Pokéball';
        if (points < 2000) return 'Greatball';
        if (points < 3000) return 'Ultraball';
        return 'Masterball';
    }

    function getTournamentWinner(date) {
        const entries = data.filter(e => e.date === date && !e.isRedemption);
        const players = {};
        entries.forEach(entry => {
            const playerLower = entry.player.toLowerCase();
            if (!players[playerLower]) players[playerLower] = { name: entry.player, total: 0 };
            players[playerLower].total += (entry.points || 0);
        });
        return Object.values(players).sort((a, b) => b.total - a.total)[0]?.name || null;
    }

    function getTournamentTotalPoints(date) {
        return data.filter(e => e.date === date).reduce((sum, entry) => sum + (entry.points || 0), 0);
    }

    function updateFilteredPlayers() {
        const players = {};
        data.forEach(entry => {
            const playerLower = entry.player.toLowerCase();
            if (!players[playerLower]) players[playerLower] = { name: entry.player, total: 0 };
            players[playerLower].total += (entry.points || 0);
        });
        filteredPlayers = Object.values(players).sort((a, b) => b.total - a.total);
        populatePlayerSelect();
    }

    function populatePlayerSelect() {
        const player1Select = document.getElementById('player1Select');
        const player2Select = document.getElementById('player2Select');
        [player1Select, player2Select].forEach(select => {
            select.innerHTML = '<option value="">Select Player</option>';
            filteredPlayers.sort((a, b) => a.name.localeCompare(b.name)).forEach(p => {
                const option = document.createElement('option');
                option.value = p.name;
                option.textContent = p.name;
                select.appendChild(option);
            });
        });
    }

    function populateDateSelect() {
        const dates = [...new Set(data.map(entry => entry.date))].sort();
        const dateSelect = document.getElementById('dateSelect');
        dateSelect.innerHTML = '<option value="">Select Date</option>';
        dates.forEach(date => {
            const option = document.createElement('option');
            option.value = date;
            option.textContent = new Date(date).toLocaleDateString('en-US', { day: '2-digit', month: 'long', year: 'numeric' });
            dateSelect.appendChild(option);
        });
    }

    function comparePlayers() {
        const player1Name = document.getElementById('player1Select').value;
        const player2Name = document.getElementById('player2Select').value;
        if (!player1Name || !player2Name || player1Name === player2Name) {
            document.getElementById('comparisonResult').innerHTML = '<h3>Battle Arena</h3><p>Select two different players for an epic battle!</p>';
            return;
        }
        const p1Data = data.filter(e => e.player.toLowerCase() === player1Name.toLowerCase());
        const p2Data = data.filter(e => e.player.toLowerCase() === player2Name.toLowerCase());
        const p1Total = p1Data.reduce((sum, e) => sum + (e.points || 0), 0);
        const p2Total = p2Data.reduce((sum, e) => sum + (e.points || 0), 0);
        const p1Ach = { '1st': 0, '2nd': 0, '3rd': 0, 'B.Challenge': 0, 'S.Challenge': 0 };
        const p2Ach = { '1st': 0, '2nd': 0, '3rd': 0, 'B.Challenge': 0, 'S.Challenge': 0 };
        p1Data.forEach(e => { for (let ach in p1Ach) if (e.achievements[ach]) p1Ach[ach]++; });
        p2Data.forEach(e => { for (let ach in p2Ach) if (e.achievements[ach]) p2Ach[ach]++; });
        const recentP1 = p1Data.sort((a, b) => new Date(b.date) - new Date(a.date))[0]?.points || 0;
        const recentP2 = p2Data.sort((a, b) => new Date(b.date) - new Date(a.date))[0]?.points || 0;
        document.getElementById('comparisonResult').innerHTML = `
            <h3>Battle Arena</h3>
            <div class="battle-stats">
                <div class="player-stats"><h4>${player1Name}</h4><p>Points: ${p1Total} (${getTrainerRank(p1Total)})</p><p>Recent: ${recentP1} pts</p><p>Achievements: 1st x${p1Ach['1st']}, 2nd x${p1Ach['2nd']}, 3rd x${p1Ach['3rd']}</p></div>
                <div class="player-stats"><h4>${player2Name}</h4><p>Points: ${p2Total} (${getTrainerRank(p2Total)})</p><p>Recent: ${recentP2} pts</p><p>Achievements: 1st x${p2Ach['1st']}, 2nd x${p2Ach['2nd']}, 3rd x${p2Ach['3rd']}</p></div>
            </div>
            <div class="battle-outcome">${p1Total > p2Total ? `${player1Name} wins!` : p2Total > p1Total ? `${player2Name} wins!` : 'It\'s a tie!'}</div>
        `;
    }

    function filterHistory() {
        const date = document.getElementById('dateSelect').value;
        const historyTimeline = document.getElementById('historyTimeline');
        if (!date) {
            historyTimeline.innerHTML = '<p class="pokedex-entry">Select a date to view tournament history!</p>';
            return;
        }
        const entries = data.filter(e => e.date === date);
        const players = {};
        entries.forEach(entry => {
            const playerLower = entry.player.toLowerCase();
            if (!players[playerLower]) players[playerLower] = { name: entry.player, total: 0 };
            players[playerLower].total += (entry.points || 0);
        });
        historyTimeline.innerHTML = Object.values(players).sort((a, b) => b.total - a.total).map(p => `
            <div class="pokedex-entry">
                <h4>${p.name}</h4>
                <p>Points: ${p.total}</p>
            </div>
        `).join('');
    }

    function getPlayerAchievementCount(playerName, achievement) {
        return data.filter(e => 
            e.player.toLowerCase() === playerName.toLowerCase() && e.achievements[achievement]
        ).length;
    }

    function getPlayerWithMost(achievement) {
        const counts = {};
        data.forEach(entry => {
            const playerLower = entry.player.toLowerCase();
            if (!counts[playerLower]) counts[playerLower] = 0;
            if (entry.achievements[achievement]) counts[playerLower]++;
        });
        return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'N/A';
    }

    function getPlayerTotalPoints(playerName) {
        return data.filter(e => e.player.toLowerCase() === playerName.toLowerCase())
            .reduce((sum, e) => sum + (e.points || 0), 0);
    }

    function getPlayerWithMostRedemptionPoints() {
        const totals = {};
        data.filter(e => e.isRedemption).forEach(entry => {
            const playerLower = entry.player.toLowerCase();
            if (!totals[playerLower]) totals[playerLower] = 0;
            totals[playerLower] += (entry.points || 0);
        });
        return Object.entries(totals).sort((a, b) => b[1] - a[1])[0]?.[0] || 'N/A';
    }

    function getPlayerChallengeCount(playerName) {
        const playerData = data.filter(e => e.player.toLowerCase() === playerName.toLowerCase());
        return playerData.filter(e => e.achievements['B.Challenge'] || e.achievements['S.Challenge']).length;
    }

    function getPlayerWithMostChallenges() {
        const totals = {};
        data.forEach(entry => {
            const playerLower = entry.player.toLowerCase();
            if (!totals[playerLower]) totals[playerLower] = 0;
            if (entry.achievements['B.Challenge'] || entry.achievements['S.Challenge']) totals[playerLower]++;
        });
        return Object.entries(totals).sort((a, b) => b[1] - a[1])[0]?.[0] || 'N/A';
    }

    function showFunFact() {
        debugLog('Showing fun fact');
        hideAll();
        generateFunFact();
        document.getElementById('funFactView').classList.remove('hidden');
        setTimeout(() => document.getElementById('funFactView').classList.add('fade-in'), 10);
    }

    function startPolling() {
        setInterval(() => {
            loadData().catch(error => debugLog(`Polling error: ${error.message}`)); // No loading icon during polling
        }, 30000); // Poll every 30 seconds
    }

    document.addEventListener('DOMContentLoaded', () => {
        debugLog('Page loaded, initializing leaderboard');
        loadData().then(() => {
            renderLeaderboard();
            startPolling();
        }).catch(error => {
            debugLog(`Error in loadData: ${error.message}`);
        });
    });
