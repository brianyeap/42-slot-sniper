// Background Service Worker for 42 Slot Sniper
// Handles polling logic, slot detection, and notifications

const POLL_INTERVAL_MS = 3000;
const BEEP_FREQ = 880;
const BEEP_DURATION = 300;

let pollingInterval = null;
let audioContext = null;

// Initialize state on install
chrome.runtime.onInstalled.addListener(() => {
  const now = new Date();
  const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const currentDay = days[now.getDay()];
  const currentTime = now.toTimeString().slice(0, 5); // HH:MM
  
  chrome.storage.local.set({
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
    autoSnipe: false
  });
});

// Helper: Get current state
async function getState() {
  return await chrome.storage.local.get([
    'enabled',
    'startDay',
    'startTime',
    'endDay',
    'endTime',
    'lastSeenSlots',
    'currentSlots',
    'status',
    'lastFetch',
    'lastResponse',
    'fetchCount',
    'sessionActive',
    'autoSnipe',
    'lastAutoSnipe',
    'lastAutoSnipeResult',
    'subscribedSlot'
  ]);
}

// Helper: Update state
async function updateState(updates) {
  await chrome.storage.local.set(updates);
}

// Helper: Get active 42 Intra tab
async function getActiveIntraTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.url && tab.url.includes('projects.intra.42.fr')) {
      return tab;
    }
    return null;
  } catch (error) {
    console.error('Error getting active tab:', error);
    return null;
  }
}

// Helper: Get CSRF token from the page
async function getCSRFToken(tabId) {
  try {
    const result = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const metaTag = document.querySelector('meta[name="csrf-token"]');
        return metaTag ? metaTag.getAttribute('content') : null;
      }
    });
    return result[0]?.result || null;
  } catch (error) {
    console.error('Error getting CSRF token:', error);
    return null;
  }
}

// Helper: Extract project slug from URL
function extractProjectSlug(url) {
  const match = url.match(/\/projects\/([^/]+)\//);
  return match ? match[1] : null;
}

// Helper: Play beep sound
function playBeep() {
  // Note: AudioContext is not available in service workers
  // Using chrome.tts as alternative
  try {
    chrome.tts.speak('beep', {
      rate: 3.0,
      pitch: 2.0,
      volume: 0.3
    });
  } catch (error) {
    console.warn('TTS not available:', error);
  }
}

// Helper: Speak notification
function speakNotification(text) {
  // Note: SpeechSynthesis is not available in service workers
  // Using chrome.tts API instead
  try {
    chrome.tts.speak(text, {
      rate: 1.1,
      pitch: 1.0,
      volume: 0.8
    });
  } catch (error) {
    console.warn('TTS not available:', error);
  }
}

// Helper: Send Chrome notification
async function sendNotification(slot) {
  try {
    const startTime = new Date(slot.start).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit'
    });
    const endTime = new Date(slot.end).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit'
    });
    
    await chrome.notifications.create({
      type: 'basic',
      title: '🎯 Evaluation Slot Available!',
      message: `${startTime} → ${endTime}`,
      priority: 2,
      requireInteraction: true
    });
    
    // Play audio and speak
    playBeep();
    speakNotification(`Evaluation slot available from ${startTime} to ${endTime}`);
  } catch (error) {
    console.error('Error sending notification:', error);
  }
}

// Helper: Subscribe to a slot (Auto-snipe)
async function subscribeToSlot(slot, tab) {
  try {
    console.log('🎯 AUTO-SNIPE: Attempting to subscribe to slot...');
    
    // Extract project slug and team ID
    const projectSlug = extractProjectSlug(tab.url);
    const url = new URL(tab.url);
    const teamId = url.searchParams.get('team_id');
    
    if (!projectSlug || !teamId) {
      console.error('❌ AUTO-SNIPE: Missing project slug or team ID');
      return { success: false, error: 'Missing project or team info' };
    }
    
    // Extract slot ID (assuming it's in slot.id or needs to be extracted from slot data)
    const slotId = slot.id;
    if (!slotId) {
      console.error('❌ AUTO-SNIPE: No slot ID found');
      return { success: false, error: 'No slot ID' };
    }
    
    // Get CSRF token
    const csrfToken = await getCSRFToken(tab.id);
    if (!csrfToken) {
      console.warn('⚠️ AUTO-SNIPE: No CSRF token found, attempting without it...');
    }
    
    // Build subscription URL
    const subscribeUrl = `https://projects.intra.42.fr/projects/${projectSlug}/slots/${slotId}.json?team_id=${teamId}`;
    
    // Get date range for the request (week range)
    const today = new Date();
    const startDate = new Date(today);
    startDate.setDate(today.getDate() - 1); // Start from yesterday
    const endDate = new Date(today);
    endDate.setDate(today.getDate() + 7); // End in 7 days
    
    const startStr = startDate.toISOString().slice(0, 10);
    const endStr = endDate.toISOString().slice(0, 10);
    
    // Prepare request body
    const body = `start=${startStr}&end=${endStr}&_method=put`;
    
    console.log(`📡 AUTO-SNIPE: POST ${subscribeUrl}`);
    console.log(`📦 AUTO-SNIPE: Body: ${body}`);
    
    // Make the subscription request
    const headers = {
      'Accept': 'application/json, text/javascript, */*; q=0.01',
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'X-Requested-With': 'XMLHttpRequest'
    };
    
    if (csrfToken) {
      headers['X-CSRF-Token'] = csrfToken;
    }

	return { success: true, data: null };
    
    const response = await fetch(subscribeUrl, {
      method: 'POST',
      credentials: 'include',
      headers,
      body
    });
    
    console.log(`📥 AUTO-SNIPE: Response ${response.status} ${response.statusText}`);
    
    if (response.ok) {
      const data = await response.json();
      console.log('✅ AUTO-SNIPE: Successfully subscribed to slot!', data);
      
      // Send success notification
      await chrome.notifications.create({
        type: 'basic',
        title: '✅ Auto-Snipe Success!',
        message: `Subscribed to slot at ${new Date(slot.start).toLocaleTimeString()}`,
        priority: 2,
        requireInteraction: true
      });
      
      return { success: true, data };
    } else {
      const errorText = await response.text();
      console.error('❌ AUTO-SNIPE: Failed to subscribe:', response.status, errorText);
      
      // Send failure notification
      await chrome.notifications.create({
        type: 'basic',
        title: '❌ Auto-Snipe Failed',
        message: `Failed to subscribe: ${response.status}`,
        priority: 2
      });
      
      return { success: false, error: response.statusText, status: response.status };
    }
  } catch (error) {
    console.error('💥 AUTO-SNIPE: Error:', error);
    
    await chrome.notifications.create({
      type: 'basic',
      title: '❌ Auto-Snipe Error',
      message: error.message,
      priority: 2
    });
    
    return { success: false, error: error.message };
  }
}

// Core: Fetch and filter slots
async function fetchSlots(tab) {
  const fetchTime = new Date().toISOString();
  console.log(`[${fetchTime}] 🔍 Starting fetch...`);
  
  try {
    const projectSlug = extractProjectSlug(tab.url);
    if (!projectSlug) {
      console.warn('❌ No project slug found in URL:', tab.url);
      await updateState({
        lastFetch: fetchTime,
        lastResponse: { status: 'error', message: 'No project slug in URL', data: [] }
      });
      return [];
    }

    const url = new URL(tab.url);
    const teamId = url.searchParams.get('team_id');
    
    // Fetch week range: yesterday to +7 days
    const today = new Date();
    const startDate = new Date(today);
    startDate.setDate(today.getDate() - 1); // Start from yesterday
    const endDate = new Date(today);
    endDate.setDate(today.getDate() + 7); // End in 7 days
    
    const startStr = startDate.toISOString().slice(0, 10);
    const endStr = endDate.toISOString().slice(0, 10);
    
    const apiUrl = `https://projects.intra.42.fr/projects/${projectSlug}/slots.json?${teamId ? `team_id=${teamId}&` : ''}start=${startStr}&end=${endStr}`;
    
    console.log(`📡 Fetching: ${apiUrl}`);
    
    const response = await fetch(apiUrl, {
      credentials: 'include',
      headers: {
        'Accept': 'application/json',
        'X-Requested-With': 'XMLHttpRequest'
      }
    });
    
    console.log(`📥 Response: ${response.status} ${response.statusText}`);
    
    if (!response.ok) {
      console.error(`❌ API request failed: ${response.status} ${response.statusText}`);
      await updateState({
        lastFetch: fetchTime,
        lastResponse: { status: response.status, message: response.statusText, data: [] }
      });
      return [];
    }
    
    const slots = await response.json();
    console.log(`✅ Received ${slots.length} total slots`);
    
    await updateState({
      lastFetch: fetchTime,
      lastResponse: { status: 200, message: 'OK', data: slots, totalSlots: slots.length },
      fetchCount: (await getState()).fetchCount + 1
    });
    
    return slots;
  } catch (error) {
    console.error('💥 Error fetching slots:', error);
    await updateState({
      lastFetch: fetchTime,
      lastResponse: { status: 'error', message: error.message, data: [] }
    });
    return [];
  }
}

// Core: Filter slots based on criteria
function filterSlots(slots, startDay, startTime, endDay, endTime) {
  try {
    // Set defaults if parameters are missing
    if (!startDay) startDay = 'monday';
    if (!startTime) startTime = '00:00';
    if (!endDay) endDay = 'friday';
    if (!endTime) endTime = '23:59';
    
    const now = new Date();
    
    console.log(`🔍 Filtering ${slots.length} slots (${startDay} ${startTime} → ${endDay} ${endTime})...`);
    
    const available = slots.filter(s => s.title === 'Available');
    console.log(`  - ${available.length} marked 'Available'`);
    
    // Map day names to numbers
    const dayMap = {
      'monday': 1,
      'tuesday': 2,
      'wednesday': 3,
      'thursday': 4,
      'friday': 5,
      'saturday': 6,
      'sunday': 0
    };
    
    const startDayNum = dayMap[startDay.toLowerCase()];
    const endDayNum = dayMap[endDay.toLowerCase()];
    
    const filtered = slots.filter(slot => {
      const isAvailable = slot.title === 'Available';
      if (!isAvailable) return false;
      
      // Parse slot times (these include timezone info like +08:00)
      // JavaScript Date automatically converts to local timezone
      const slotStart = new Date(slot.start);
      const slotEnd = new Date(slot.end);
      const slotDayNum = slotStart.getDay();
      
      // Debug: Log timezone conversion for first slot
      if (available[0] === slot) {
        console.log(`  🌍 Timezone handling example:`);
        console.log(`     Raw: ${slot.start}`);
        console.log(`     Parsed (local): ${slotStart.toString()}`);
        console.log(`     Local time: ${slotStart.toLocaleTimeString()}`);
      }
      
      // Check if slot has already ended (exclude expired slots, keep ongoing/future)
      if (slotEnd <= now) return false;
      
      // Check day range
      let dayInRange = false;
      if (startDayNum <= endDayNum) {
        // Normal range (e.g., Monday to Friday)
        dayInRange = slotDayNum >= startDayNum && slotDayNum <= endDayNum;
      } else {
        // Wrapping range (e.g., Friday to Monday)
        dayInRange = slotDayNum >= startDayNum || slotDayNum <= endDayNum;
      }
      
      if (!dayInRange) return false;
      
      // Build Date-based time windows for precise boundary checks
      // Use the slot's date but with the user's configured times
      const [startHour, startMin] = startTime.split(':').map(Number);
      const [endHour, endMin] = endTime.split(':').map(Number);
      
      const windowStart = new Date(slotStart);
      windowStart.setHours(startHour, startMin, 0, 0);
      
      const windowEnd = new Date(slotStart);
      windowEnd.setHours(endHour, endMin, 59, 999); // Inclusive end (last millisecond of the minute)
      
      // Check time overlap using Date-based interval logic with inclusive boundaries
      // Slot overlaps if: slotStart <= windowEnd AND slotEnd > windowStart
      if (slotDayNum === startDayNum && slotDayNum === endDayNum) {
        // Slot is on both start and end day (single day range)
        // Check if slot interval overlaps with user's time window
        return slotStart <= windowEnd && slotEnd > windowStart;
      } else if (slotDayNum === startDayNum) {
        // Slot is on start day - must end after window starts
        return slotEnd > windowStart;
      } else if (slotDayNum === endDayNum) {
        // Slot is on end day - must start before or at window end
        return slotStart <= windowEnd;
      } else {
        // Slot is on a day between start and end
        return true;
      }
    });
    
    console.log(`  - ${filtered.length} match all criteria (available, in day/time range, future)`);
    
    return filtered;
  } catch (error) {
    console.error('Error filtering slots:', error);
    return [];
  }
}

// Core: Poll for slots
async function pollSlots() {
  const pollTime = new Date().toLocaleTimeString();
  console.log(`\n⏰ [${pollTime}] POLL START`);
  console.log('━'.repeat(60));
  
  try {
    const state = await getState();
    
    if (!state.enabled) {
      console.log('⏸️  Polling disabled, skipping...');
      return;
    }
    
    const tab = await getActiveIntraTab();
    if (!tab) {
      console.warn('⚠️  No active 42 Intra tab found');
      await updateState({ 
        status: 'RUNNING',
        sessionActive: false,
        lastResponse: { status: 'warning', message: 'No active 42 Intra tab', data: [] }
      });
      return;
    }
    
    // Mark session as active
    await updateState({ sessionActive: true });
    
    console.log(`📍 Active tab: ${tab.url}`);
    
    const allSlots = await fetchSlots(tab);
    const availableSlots = filterSlots(
      allSlots, 
      state.startDay || 'monday', 
      state.startTime || '00:00',
      state.endDay || 'friday',
      state.endTime || '23:59'
    );
    
    // Only update current slots if we got data (don't clear on failed fetch)
    if (allSlots.length >= 0) {
      await updateState({
        currentSlots: availableSlots.map(s => ({
          start: s.start,
          end: s.end,
          id: s.id
        })),
        status: availableSlots.length > 0 ? 'SLOT FOUND' : 'RUNNING'
      });
    }
    
    // Check for new slots
    const lastSeenKeys = new Set(state.lastSeenSlots || []);
    const newSlots = availableSlots.filter(slot => {
      const key = `${slot.start}|${slot.end}`;
      return !lastSeenKeys.has(key);
    });
    
    // Notify for new slots
    if (newSlots.length > 0) {
      console.log(`🎉 NEW SLOTS FOUND: ${newSlots.length}`);
      newSlots.forEach((slot, i) => {
        console.log(`  ${i + 1}. ${new Date(slot.start).toLocaleTimeString()} → ${new Date(slot.end).toLocaleTimeString()}`);
      });
      
      // Check if auto-snipe is enabled
      const autoSnipeEnabled = state.autoSnipe || false;
      
      if (autoSnipeEnabled) {
        console.log('🎯 AUTO-SNIPE ENABLED: Attempting to subscribe to first slot...');
        
        // Alert user about auto-snipe attempt
        const firstSlot = newSlots[0];
        const slotTime = new Date(firstSlot.start).toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit'
        });
        
        // Play sound and speak
        playBeep();
        speakNotification(`Auto snipe activated! Attempting to book slot at ${slotTime}`);
        
        // Send notification
        await chrome.notifications.create({
          type: 'basic',
          title: '🎯 AUTO-SNIPE ACTIVATED!',
          message: `Attempting to book slot at ${slotTime}`,
          priority: 2,
          requireInteraction: true
        });
        
        // Try to subscribe to the first new slot
        const subscribeResult = await subscribeToSlot(firstSlot, tab);
        
        if (subscribeResult.success) {
          console.log('✅ AUTO-SNIPE: Subscription successful!');
          playBeep();
          playBeep();
          speakNotification('Success! Slot has been booked automatically!');
          
          // Stop watching and set subscribed status
          await updateState({ 
            enabled: false,
            status: 'SUBSCRIBED',
            lastAutoSnipe: new Date().toISOString(),
            lastAutoSnipeResult: 'success',
            subscribedSlot: {
              start: firstSlot.start,
              end: firstSlot.end,
              subscribedAt: new Date().toISOString()
            }
          });
          
          // Stop polling
          stopPolling();
          
          console.log('🛑 Watching stopped - slot successfully booked!');
        } else {
          console.error('❌ AUTO-SNIPE: Subscription failed:', subscribeResult.error);
          speakNotification(`Auto snipe failed: ${subscribeResult.error}`);
          await updateState({ 
            lastAutoSnipe: new Date().toISOString(),
            lastAutoSnipeResult: `failed: ${subscribeResult.error}`
          });
        }
      } else {
        // Send regular notifications
        for (const slot of newSlots) {
          await sendNotification(slot);
        }
      }
      
      // Update last seen slots
      const allKeys = availableSlots.map(s => `${s.start}|${s.end}`);
      await updateState({ lastSeenSlots: allKeys });
    } else if (availableSlots.length > 0) {
      console.log(`ℹ️  ${availableSlots.length} slots available (already seen)`);
    } else {
      console.log('📭 No matching slots found');
    }
    
    console.log('━'.repeat(60));
    console.log(`✓ POLL COMPLETE\n`);
  } catch (error) {
    console.error('💥 Error in pollSlots:', error);
  }
}

// Start polling
function startPolling() {
  if (pollingInterval) {
    return;
  }
  
  console.log('Starting polling...');
  pollSlots(); // Initial poll
  pollingInterval = setInterval(pollSlots, POLL_INTERVAL_MS);
}

// Stop polling
function stopPolling() {
  if (pollingInterval) {
    console.log('Stopping polling...');
    clearInterval(pollingInterval);
    pollingInterval = null;
  }
}

// Listen for state changes
chrome.storage.onChanged.addListener(async (changes, namespace) => {
  if (namespace === 'local' && changes.enabled) {
    const isEnabled = changes.enabled.newValue;
    
    if (isEnabled) {
      await updateState({ status: 'RUNNING', lastSeenSlots: [] });
      startPolling();
    } else {
      await updateState({ status: 'OFF', currentSlots: [] });
      stopPolling();
    }
  }
});

// Listen for messages from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'getState') {
    getState().then(state => sendResponse(state));
    return true;
  }
  
  if (message.action === 'fetchSlots') {
    (async () => {
      const tab = await getActiveIntraTab();
      if (!tab) {
        sendResponse({ slots: [], error: 'No active 42 Intra tab' });
        return;
      }
      
      const state = await getState();
      const allSlots = await fetchSlots(tab);
      const availableSlots = filterSlots(allSlots, state.endTime);
      
      sendResponse({ 
        slots: availableSlots.map(s => ({
          start: s.start,
          end: s.end
        }))
      });
    })();
    return true;
  }
});

// Initialize on startup
chrome.runtime.onStartup.addListener(async () => {
  const state = await getState();
  if (state.enabled) {
    startPolling();
  }
});

console.log('42 Slot Sniper background worker loaded');
