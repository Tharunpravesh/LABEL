(() => {
  // Password gate (client-side salted hash check)
  const GATE_KEY = "theOnlyOne_unlocked";
  const GATE_HASH = "0a8666ff";

  function hashPassword(input) {
    const bytes = new TextEncoder().encode("theOnlyOne::" + input);
    let h = 2166136261;
    for (let i = 0; i < bytes.length; i++) {
      h ^= bytes[i];
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h.toString(16).padStart(8, "0");
  }

  const gateScreen = document.getElementById("password-gate");
  const gateForm = document.getElementById("gate-form");
  const gateInput = document.getElementById("gate-input");
  const gateEye = document.getElementById("gate-eye");
  const gateError = document.getElementById("gate-error");

  function unlockGate(instant = false) {
    if (!gateScreen) return;
    document.body.classList.remove("is-gated");
    if (instant) {
      gateScreen.classList.add("hidden");
    } else {
      gateScreen.classList.add("is-leaving");
      setTimeout(() => gateScreen.classList.add("hidden"), 360);
    }
  }

  if (gateScreen && sessionStorage.getItem(GATE_KEY) === "yes") {
    unlockGate(true);
  }

  if (gateEye && gateInput) {
    gateEye.addEventListener("click", () => {
      const showing = gateInput.type === "text";
      gateInput.type = showing ? "password" : "text";
      gateEye.textContent = showing ? "Show" : "Hide";
    });
  }

  if (gateForm && gateInput) {
    gateForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const value = gateInput.value.trim();
      if (hashPassword(value) === GATE_HASH) {
        sessionStorage.setItem(GATE_KEY, "yes");
        gateError.classList.add("hidden");
        unlockGate(false);
        setTimeout(() => updateBirthdayState(), 120);
      } else {
        gateError.classList.remove("hidden");
        gateForm.classList.remove("is-shaking");
        gateForm.getBoundingClientRect();
        gateForm.classList.add("is-shaking");
        gateInput.select();
      }
    });
  }

  // Birthday settings: January 02 (JavaScript months are 0-indexed, so 0 = January)
  const BIRTHDAY_MONTH = 0;
  const BIRTHDAY_DAY = 2;

  const params = new URLSearchParams(window.location.search);
  let forcePreview = params.get("preview") === "birthday";
  let isCandleLit = true;
  let isBirthdayActive = false;
  let micStream = null;
  let micCtx = null;
  let micRaf = null;
  let micListening = false;

  // DOM elements
  const previewToggle = document.getElementById("preview-toggle");
  const heroEyebrow = document.getElementById("hero-eyebrow");
  const heroSubtitle = document.getElementById("hero-subtitle");
  const countdownHeading = document.getElementById("countdown-heading");
  const modeChip = document.getElementById("mode-chip");
  const countdownGrid = document.getElementById("countdown-grid");
  const birthdayBanner = document.getElementById("birthday-banner");
  const cdDays = document.getElementById("cd-days");
  const cdHours = document.getElementById("cd-hours");
  const cdMins = document.getElementById("cd-mins");
  const cdSecs = document.getElementById("cd-secs");

  const cakeCard = document.getElementById("cake-card");
  const cakeChip = document.getElementById("cake-chip");
  const cakeCaption = document.getElementById("cake-caption");
  const cakeNote = document.getElementById("cake-note");
  const flameWrap = document.getElementById("candle-flame-wrap");
  const candleFlame = document.getElementById("candle-flame");
  const candleSmoke = document.getElementById("candle-smoke");
  const blowBtn = document.getElementById("blow-btn");
  const micBtn = document.getElementById("mic-btn");

  const galleryChip = document.getElementById("gallery-chip");
  const photoCards = document.querySelectorAll("#gallery-grid .photo-card");

  const envelope = document.getElementById("envelope");
  const letterBox = document.getElementById("letter-box");
  const openLetterBtn = document.getElementById("open-letter-btn");
  const letterChip = document.getElementById("letter-chip");
  const letterIntro = document.getElementById("letter-intro");
  const letterModal = document.getElementById("letter-modal");
  const closeModalBtn = document.getElementById("close-modal-btn");
  const foldLetterBtn = document.getElementById("fold-letter-btn");
  const confettiLayer = document.getElementById("confetti-layer");

  function pad(num) {
    return String(num).padStart(2, "0");
  }

  function checkIsJan02(now) {
    return now.getMonth() === BIRTHDAY_MONTH && now.getDate() === BIRTHDAY_DAY;
  }

  function getNextJan02(now) {
    const target = new Date(now.getFullYear(), BIRTHDAY_MONTH, BIRTHDAY_DAY, 0, 0, 0, 0);
    if (now >= target) {
      target.setFullYear(target.getFullYear() + 1);
    }
    return target;
  }

  function launchConfetti(count = 48) {
    const colors = ["#1E4D3B", "#7CA08A", "#C4A46B", "#C9BDA8", "#FFFFFF"];
    for (let i = 0; i < count; i++) {
      const piece = document.createElement("span");
      piece.className = "confetti-piece";
      piece.style.background = colors[i % colors.length];
      piece.style.left = Math.random() * 100 + "vw";
      piece.style.setProperty("--drift", (Math.random() * 140 - 70).toFixed(0) + "px");
      piece.style.setProperty("--spin", (Math.random() * 720 - 360).toFixed(0) + "deg");
      piece.style.setProperty("--dur", (1.8 + Math.random() * 1.4).toFixed(2) + "s");
      confettiLayer.appendChild(piece);
      setTimeout(() => piece.remove(), 3400);
    }
  }

  function stopMic() {
    if (micRaf) cancelAnimationFrame(micRaf);
    micRaf = null;
    if (micStream) {
      micStream.getTracks().forEach((t) => t.stop());
      micStream = null;
    }
    if (micCtx) {
      micCtx.close().catch(() => {});
      micCtx = null;
    }
    micListening = false;
    micBtn.textContent = "Use Mic to Blow";
  }

  function blowOutCandle() {
    if (!isBirthdayActive || !isCandleLit) return;
    isCandleLit = false;
    stopMic();
    updateCakeUI();
    candleSmoke.classList.remove("hidden", "smoke-anim");
    candleSmoke.getBoundingClientRect(); // restart smoke animation
    candleSmoke.classList.add("smoke-anim");
    setTimeout(() => candleSmoke.classList.add("hidden"), 980);
    launchConfetti(56);
  }

  function relightCandle() {
    isCandleLit = true;
    candleSmoke.classList.add("hidden");
    updateCakeUI();
  }

  async function toggleMicBlow() {
    if (!isBirthdayActive || !isCandleLit) return;
    if (micListening) {
      stopMic();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      cakeNote.textContent = "Microphone isn't supported here — just tap 'Blow the Candle'.";
      return;
    }
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      micCtx = new AudioCtx();
      const source = micCtx.createMediaStreamSource(micStream);
      const analyser = micCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      micListening = true;
      micBtn.textContent = "Listening... Blow!";
      cakeNote.textContent = "Blow gently toward your phone mic (or tap the button).";

      const listen = () => {
        if (!micListening) return;
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((sum, v) => sum + v, 0) / data.length;
        if (avg > 52) {
          blowOutCandle();
          return;
        }
        micRaf = requestAnimationFrame(listen);
      };
      listen();
    } catch {
      cakeNote.textContent = "Mic permission skipped — tap 'Blow the Candle' instead.";
    }
  }

  function updateCakeUI() {
    if (!isBirthdayActive) {
      cakeCard.classList.add("is-locked");
      cakeChip.textContent = "Unlocks Jan 02";
      cakeChip.classList.remove("is-live");
      cakeCaption.textContent = "Come back on January 02 to light your candle and make a wish.";
      flameWrap.classList.add("hidden");
      blowBtn.disabled = true;
      blowBtn.textContent = "Unlocks on Jan 02";
      micBtn.classList.add("hidden");
      cakeNote.textContent = "Unlocks automatically at 12:00 AM on January 02.";
      return;
    }

    cakeCard.classList.remove("is-locked");
    cakeChip.textContent = isCandleLit ? "Ready to Blow" : "Wish Made";
    cakeChip.classList.add("is-live");
    blowBtn.disabled = false;

    if (isCandleLit) {
      flameWrap.classList.remove("hidden");
      cakeCaption.textContent = "Make a quiet wish for your 20s, then blow out the candle.";
      blowBtn.textContent = "Blow the Candle";
      micBtn.classList.remove("hidden");
      cakeNote.textContent = "Tap the flame, use the button, or blow into your mic.";
    } else {
      flameWrap.classList.add("hidden");
      cakeCaption.textContent = "Happy 20th, Kaviya B! May every wish find its way to you.";
      blowBtn.textContent = "Relight Candle";
      micBtn.classList.add("hidden");
      cakeNote.textContent = "Now scroll down to open your secret letter.";
    }
  }

  function updateBirthdayState() {
    const now = new Date();
    const shouldBeBirthday = forcePreview || checkIsJan02(now);

    if (shouldBeBirthday !== isBirthdayActive) {
      isBirthdayActive = shouldBeBirthday;
      if (isBirthdayActive) {
        isCandleLit = true;
        launchConfetti(32);
      } else {
        stopMic();
        closeLetterModal();
        envelope.classList.remove("is-open");
      }
      updateCakeUI();
      updateGalleryUI();
      updateLetterUI();
    }

    if (previewToggle) {
      previewToggle.setAttribute("aria-pressed", String(forcePreview));
      previewToggle.textContent = forcePreview ? "Exit Preview" : "Preview Jan 02";
    }

    if (isBirthdayActive) {
      heroEyebrow.textContent = "Happy 20th Birthday • Jan 02";
      heroSubtitle.textContent = "Today is all about you. Make a wish and open your secret letter.";
      countdownHeading.textContent = "Celebration Mode";
      modeChip.textContent = forcePreview ? "Preview" : "Live Today";
      modeChip.classList.add("is-live");
      countdownGrid.classList.add("hidden");
      birthdayBanner.classList.remove("hidden");
    } else {
      heroEyebrow.textContent = "January 02 • Turning 20";
      heroSubtitle.textContent = "A quiet little corner made just for your special day.";
      countdownHeading.textContent = "Countdown to Jan 02";
      modeChip.textContent = "Counting Down";
      modeChip.classList.remove("is-live");
      countdownGrid.classList.remove("hidden");
      birthdayBanner.classList.add("hidden");

      const target = getNextJan02(now);
      const diff = Math.max(0, target - now);
      const days = Math.floor(diff / 86400000);
      const hours = Math.floor((diff % 86400000) / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);

      cdDays.textContent = pad(days);
      cdHours.textContent = pad(hours);
      cdMins.textContent = pad(mins);
      cdSecs.textContent = pad(secs);
    }
  }

  // Photo gallery lock controls (unlocks Jan 02 at 12:00 AM)
  function updateGalleryUI() {
    if (!isBirthdayActive) {
      galleryChip.textContent = "Unlocks Jan 02";
      galleryChip.classList.remove("is-live");
      photoCards.forEach((card) => card.classList.add("is-locked"));
      return;
    }

    galleryChip.textContent = "Unlocked";
    galleryChip.classList.add("is-live");
    photoCards.forEach((card) => card.classList.remove("is-locked"));
  }

  // Secret letter envelope controls (locked until Jan 02)
  function updateLetterUI() {
    if (!isBirthdayActive) {
      letterBox.classList.add("is-locked");
      envelope.setAttribute("tabindex", "-1");
      envelope.setAttribute("aria-disabled", "true");
      envelope.setAttribute("aria-expanded", "false");
      envelope.setAttribute("aria-label", "Secret birthday letter locked until Jan 02");
      letterChip.textContent = "Unlocks Jan 02";
      letterChip.classList.remove("is-live");
      letterIntro.textContent = "This secret letter stays sealed until January 02.";
      openLetterBtn.disabled = true;
      openLetterBtn.textContent = "Unlocks on Jan 02";
      return;
    }

    letterBox.classList.remove("is-locked");
    envelope.setAttribute("tabindex", "0");
    envelope.setAttribute("aria-disabled", "false");
    envelope.setAttribute("aria-label", "Open secret birthday letter");
    openLetterBtn.disabled = false;

    if (envelope.classList.contains("is-open")) {
      letterChip.textContent = "Opened";
      letterChip.classList.add("is-live");
      letterIntro.textContent = "Letter unsealed — enjoy every word.";
      openLetterBtn.textContent = "Read Secret Letter";
    } else {
      letterChip.textContent = "Ready to Open";
      letterChip.classList.add("is-live");
      letterIntro.textContent = "A message is tucked safely inside. Tap the wax seal to open it.";
      openLetterBtn.textContent = "Break Seal & Open";
    }
  }

  function openLetter() {
    if (!isBirthdayActive) return;
    envelope.classList.add("is-open");
    envelope.setAttribute("aria-expanded", "true");
    updateLetterUI();

    setTimeout(() => {
      if (!isBirthdayActive) return;
      letterModal.classList.remove("hidden");
      document.body.style.overflow = "hidden";
    }, 520);
  }

  function closeLetterModal() {
    letterModal.classList.add("hidden");
    document.body.style.overflow = "";
  }

  function sealLetterBack() {
    closeLetterModal();
    envelope.classList.remove("is-open");
    envelope.setAttribute("aria-expanded", "false");
    updateLetterUI();
  }

  // Event listeners
  if (previewToggle) {
    previewToggle.addEventListener("click", () => {
      forcePreview = !forcePreview;
      updateBirthdayState();
    });
  }

  blowBtn.addEventListener("click", () => {
    if (!isBirthdayActive) return;
    if (isCandleLit) {
      blowOutCandle();
    } else {
      relightCandle();
    }
  });

  candleFlame.addEventListener("click", blowOutCandle);
  micBtn.addEventListener("click", toggleMicBlow);

  envelope.addEventListener("click", () => {
    if (!isBirthdayActive) return;
    if (envelope.classList.contains("is-open")) {
      letterModal.classList.remove("hidden");
      document.body.style.overflow = "hidden";
    } else {
      openLetter();
    }
  });

  envelope.addEventListener("keydown", (e) => {
    if (!isBirthdayActive) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      envelope.click();
    }
  });

  openLetterBtn.addEventListener("click", () => {
    if (!isBirthdayActive) return;
    if (envelope.classList.contains("is-open")) {
      letterModal.classList.remove("hidden");
      document.body.style.overflow = "hidden";
    } else {
      openLetter();
    }
  });

  closeModalBtn.addEventListener("click", closeLetterModal);
  foldLetterBtn.addEventListener("click", sealLetterBack);
  letterModal.addEventListener("click", (e) => {
    if (e.target === letterModal) closeLetterModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !letterModal.classList.contains("hidden")) {
      closeLetterModal();
    }
  });

  // Scroll reveal observer
  const revealEls = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 }
    );
    revealEls.forEach((el) => observer.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("is-visible"));
  }

  // Initial render + live 1s tick
  updateCakeUI();
  updateGalleryUI();
  updateLetterUI();
  updateBirthdayState();
  setInterval(updateBirthdayState, 1000);
})();
