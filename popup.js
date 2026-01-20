// Popup UI Logic for 42 Slot Sniper
// Handles user interactions and state display

const MAX_DISPLAYED_SLOTS = 3;

// DOM Elements
const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');
const statusIndicator = document.getElementById('statusIndicator');
const slotsList = document.getElementById('slotsList');
const startDaySelect = document.getElementById('startDaySelect');
const startTimeInput = document.getElementById('startTimeInput');
const endDaySelect = document.getElementById('endDaySelect');
const endTimeInput = document.getElementById('endTimeInput');
const toggleButton = document.getElementById('toggleButton');
const buttonText = document.getElementById('buttonText');
const resetButton = document.getElementById('resetButton');
const fullResetButton = document.getElementById('fullResetButton');
const feedbackSection = document.getElementById('feedbackSection');
const feedbackContent = document.getElementById('feedbackContent');
const sessionSection = document.getElementById('sessionSection');
const sessionIndicator = document.getElementById('sessionIndicator');
const sessionText = document.getElementById('sessionText');
const autoSnipeToggle = document.getElementById('autoSnipeToggle');

// State
let currentState = null;

// Initialize popup
async function init() {
  await loadState();
  await loadSlots();
  attachEventListeners();
  
  // Auto-refresh slots every 3 seconds while popup is open
  setInterval(loadSlots, 3000);
}

// Load current state from storage
async function loadState() {
  try {
    currentState = await chrome.storage.local.get([
      'enabled',
      'startDay',
      'startTime',
      'endDay',
      'endTime',
      'status',
      'currentSlots',
      'lastFetch',
      'lastResponse',
      'fetchCount',
      'sessionActive',
      'autoSnipe',
      'subscribedSlot'
    ]);
    
    // Set default values if not present
    const now = new Date();
    const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const currentDay = days[now.getDay()];
    const currentTime = now.toTimeString().slice(0, 5);
    
    if (currentState.startDay === undefined) {
      currentState.startDay = currentDay;
    }
    if (currentState.startTime === undefined) {
      currentState.startTime = currentTime;
    }
    if (currentState.endDay === undefined) {
      currentState.endDay = 'friday';
    }
    if (currentState.endTime === undefined) {
      currentState.endTime = '23:59';
    }
    if (currentState.enabled === undefined) {
      currentState.enabled = false;
    }
    if (currentState.status === undefined) {
      currentState.status = 'OFF';
    }
    
    updateUI();
    updateFeedback();
  } catch (error) {
    console.error('Error loading state:', error);
  }
}

// Update UI based on current state
function updateUI() {
  if (!currentState) return;
  
  // Update status indicator
  const status = currentState.status || 'OFF';
  statusText.textContent = status;
  
  // Remove all status classes
  statusIndicator.classList.remove('status-off', 'status-running', 'status-found', 'status-subscribed');
  
  // Add appropriate class
  if (status === 'OFF') {
    statusIndicator.classList.add('status-off');
  } else if (status === 'RUNNING') {
    statusIndicator.classList.add('status-running');
  } else if (status === 'SLOT FOUND') {
    statusIndicator.classList.add('status-found');
  } else if (status === 'SUBSCRIBED') {
    statusIndicator.classList.add('status-subscribed');
  }
  
  // Update day/time inputs
  startDaySelect.value = currentState.startDay || 'monday';
  startTimeInput.value = currentState.startTime || '00:00';
  endDaySelect.value = currentState.endDay || 'friday';
  endTimeInput.value = currentState.endTime || '23:59';
  
  // Update button
  if (currentState.enabled) {
    buttonText.textContent = 'Stop Watching';
    toggleButton.classList.add('active');
  } else {
    buttonText.textContent = 'Start Watching';
    toggleButton.classList.remove('active');
  }
  
  // Update slots display
  displaySlots(currentState.currentSlots || []);
  
  // Show subscribed slot if exists
  if (currentState.subscribedSlot) {
    displaySubscribedSlot(currentState.subscribedSlot);
  }
  
  // Update session status
  updateSessionStatus();
  
  // Update auto-snipe toggle
  autoSnipeToggle.checked = currentState.autoSnipe || false;
}

// Helper: Get relative time
function getRelativeTime(isoString) {
  if (!isoString) return 'Never';
  
  const now = new Date();
  const then = new Date(isoString);
  const diffMs = now - then;
  const diffSeconds = Math.floor(diffMs / 1000);
  
  if (diffSeconds < 5) return 'Just now';
  if (diffSeconds < 60) return `${diffSeconds} seconds ago`;
  
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes === 1) return '1 minute ago';
  if (diffMinutes < 60) return `${diffMinutes} minutes ago`;
  
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours === 1) return '1 hour ago';
  return `${diffHours} hours ago`;
}

// Update session status display
function updateSessionStatus() {
  const isActive = currentState.sessionActive || false;
  
  if (isActive) {
    sessionText.textContent = '✓ 42 Intra session active';
    sessionIndicator.classList.add('session-active');
    sessionIndicator.classList.remove('session-inactive');
  } else {
    sessionText.textContent = '⚠ No 42 Intra tab detected';
    sessionIndicator.classList.add('session-inactive');
    sessionIndicator.classList.remove('session-active');
  }
}

// Update API feedback display
function updateFeedback() {
  if (!currentState || !currentState.lastResponse) {
    feedbackContent.innerHTML = `
      <span class="feedback-icon">⏳</span>
      <span class="feedback-text">Waiting for first fetch...</span>
    `;
    feedbackSection.className = 'feedback-section feedback-waiting';
    return;
  }
  
  const response = currentState.lastResponse;
  const lastFetch = getRelativeTime(currentState.lastFetch);
  const fetchCount = currentState.fetchCount || 0;
  
  let icon, message, className;
  
  if (response.status === 200) {
    const totalSlots = response.totalSlots || 0;
    const availableCount = (currentState.currentSlots || []).length;
    
    if (totalSlots === 0) {
      icon = '📭';
      message = `200 OK • No slots in API response (${fetchCount} fetches)`;
      className = 'feedback-empty';
    } else if (availableCount === 0) {
      icon = '📊';
      message = `200 OK • ${totalSlots} slot${totalSlots > 1 ? 's' : ''} found, 0 match criteria`;
      className = 'feedback-filtered';
    } else {
      icon = '✅';
      message = `200 OK • ${availableCount}/${totalSlots} slot${totalSlots > 1 ? 's' : ''} available`;
      className = 'feedback-success';
    }
  } else if (response.status === 'error') {
    icon = '❌';
    message = `Error: ${response.message}`;
    className = 'feedback-error';
  } else if (response.status === 'warning') {
    icon = '⚠️';
    message = response.message;
    className = 'feedback-warning';
  } else {
    icon = '⚠️';
    message = `${response.status} ${response.message}`;
    className = 'feedback-error';
  }
  
  feedbackContent.innerHTML = `
    <span class="feedback-icon">${icon}</span>
    <div class="feedback-details">
      <span class="feedback-text">${message}</span>
      <span class="feedback-time">Last fetch: ${lastFetch}</span>
    </div>
  `;
  feedbackSection.className = `feedback-section ${className}`;
}

// Display slots in the UI
function displaySlots(slots) {
  if (!slots || slots.length === 0) {
    slotsList.innerHTML = '<div class="empty-state">No available slots</div>';
    return;
  }
  
  // Limit to MAX_DISPLAYED_SLOTS
  const displayedSlots = slots.slice(0, MAX_DISPLAYED_SLOTS);
  
  slotsList.innerHTML = displayedSlots.map(slot => {
    const startTime = formatTime(slot.start);
    const endTime = formatTime(slot.end);
    return `
      <div class="slot-item">
        <span class="slot-icon">⏰</span>
        <span class="slot-time">${startTime} → ${endTime}</span>
      </div>
    `;
  }).join('');
  
  // Add "more" indicator if there are additional slots
  if (slots.length > MAX_DISPLAYED_SLOTS) {
    const remaining = slots.length - MAX_DISPLAYED_SLOTS;
    slotsList.innerHTML += `
      <div class="slot-more">
        +${remaining} more slot${remaining > 1 ? 's' : ''}
      </div>
    `;
  }
}

// Display subscribed slot
function displaySubscribedSlot(subscribedSlot) {
  const startTime = formatTime(subscribedSlot.start);
  const endTime = formatTime(subscribedSlot.end);
  const subscribedAt = getRelativeTime(subscribedSlot.subscribedAt);
  
  slotsList.innerHTML = `
    <div class="subscribed-slot">
      <div class="subscribed-icon">✅</div>
      <div class="subscribed-details">
        <div class="subscribed-title">Successfully Subscribed!</div>
        <div class="subscribed-time">${startTime} → ${endTime}</div>
        <div class="subscribed-when">Booked ${subscribedAt}</div>
      </div>
    </div>
  `;
}

// Format time for display
function formatTime(dateString) {
  try {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
  } catch (error) {
    return dateString;
  }
}

// Load slots from background
async function loadSlots() {
  try {
    // Get current state first
    await loadState();
    
    // If enabled, fetch fresh slots
    if (currentState.enabled) {
      chrome.runtime.sendMessage({ action: 'fetchSlots' }, (response) => {
        if (response && response.slots) {
          displaySlots(response.slots);
        }
      });
    }
  } catch (error) {
    console.error('Error loading slots:', error);
  }
}

// Toggle watching state
async function toggleWatching() {
  try {
    const newEnabled = !currentState.enabled;
    
    // Update state
    await chrome.storage.local.set({
      enabled: newEnabled,
      status: newEnabled ? 'RUNNING' : 'OFF',
      currentSlots: newEnabled ? currentState.currentSlots : [],
      lastSeenSlots: newEnabled ? [] : currentState.lastSeenSlots
    });
    
    // Reload state and update UI
    await loadState();
    
    // If just enabled, immediately fetch slots
    if (newEnabled) {
      await loadSlots();
    }
  } catch (error) {
    console.error('Error toggling watching:', error);
  }
}

// Handle time input change
async function handleTimeChange() {
  try {
    const startDay = startDaySelect.value;
    const startTime = startTimeInput.value;
    const endDay = endDaySelect.value;
    const endTime = endTimeInput.value;
    
    // Validate time format
    if (!/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) {
      console.error('Invalid time format');
      return;
    }
    
    // Update state
    await chrome.storage.local.set({ 
      startDay,
      startTime,
      endDay,
      endTime
    });
    
    // Reload state
    await loadState();
    
    // If watching is active, reset seen slots to re-evaluate
    if (currentState.enabled) {
      await chrome.storage.local.set({ lastSeenSlots: [] });
      await loadSlots();
    }
  } catch (error) {
    console.error('Error updating time:', error);
  }
}

// Handle auto-snipe toggle change
async function handleAutoSnipeChange() {
  try {
    const isEnabled = autoSnipeToggle.checked;
    
    await chrome.storage.local.set({ autoSnipe: isEnabled });
    
    console.log(`Auto-snipe ${isEnabled ? 'enabled' : 'disabled'}`);
    
    // Show feedback
    if (isEnabled) {
      // Visual feedback that auto-snipe is on
      autoSnipeToggle.parentElement.parentElement.style.background = '#f0fff4';
      setTimeout(() => {
        autoSnipeToggle.parentElement.parentElement.style.background = '';
      }, 300);
    }
  } catch (error) {
    console.error('Error toggling auto-snipe:', error);
  }
}

// Reset seen slots
async function handleResetSlots() {
  try {
    await chrome.storage.local.set({ lastSeenSlots: [] });
    console.log('🔄 Reset seen slots');
    
    // Visual feedback
    resetButton.textContent = '✅ Reset!';
    resetButton.style.background = '#48bb78';
    
    setTimeout(() => {
      resetButton.textContent = '🔄 Reset Seen Slots';
      resetButton.style.background = '';
    }, 1500);
    
    // Trigger immediate poll if watching is active
    if (currentState.enabled) {
      await loadSlots();
    }
  } catch (error) {
    console.error('Error resetting slots:', error);
  }
}

// Full reset to initial state
async function handleFullReset() {
  try {
    const now = new Date();
    const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const currentDay = days[now.getDay()];
    const currentTime = now.toTimeString().slice(0, 5);
    
    // Reset to initial state
    await chrome.storage.local.set({
      enabled: false,
      startDay: currentDay,
      startTime: currentTime,
      endDay: 'friday',
      endTime: '23:59',
      lastSeenSlots: [],
      currentSlots: [],
      status: 'OFF',
      lastFetch: null,
      lastResponse: null,
      fetchCount: 0,
      sessionActive: false,
      autoSnipe: false,
      subscribedSlot: null,
      lastAutoSnipe: null,
      lastAutoSnipeResult: null
    });
    
    console.log('⚡ Full reset completed');
    
    // Visual feedback
    fullResetButton.textContent = '✅ Reset Complete!';
    fullResetButton.style.background = '#48bb78';
    fullResetButton.style.color = 'white';
    
    setTimeout(() => {
      fullResetButton.textContent = '⚡ Full Reset';
      fullResetButton.style.background = '';
      fullResetButton.style.color = '';
      
      // Reload state to update UI
      loadState();
    }, 1500);
  } catch (error) {
    console.error('Error performing full reset:', error);
  }
}

// Attach event listeners
function attachEventListeners() {
  toggleButton.addEventListener('click', toggleWatching);
  startDaySelect.addEventListener('change', handleTimeChange);
  startTimeInput.addEventListener('change', handleTimeChange);
  endDaySelect.addEventListener('change', handleTimeChange);
  endTimeInput.addEventListener('change', handleTimeChange);
  autoSnipeToggle.addEventListener('change', handleAutoSnipeChange);
  resetButton.addEventListener('click', handleResetSlots);
  fullResetButton.addEventListener('click', handleFullReset);
  
  // Listen for storage changes (from background)
  chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'local') {
      loadState();
    }
  });
}

// Start the popup
document.addEventListener('DOMContentLoaded', init);
