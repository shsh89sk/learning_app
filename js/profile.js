(function (global) {
  const STORAGE_KEY = "limud.profile.v1";
  const PIN_KEY = "limud.parentPin.v1";
  const DEFAULT_PIN = "1234";

  const CHILDREN = {
    stav: {
      id: "stav",
      name: "סתיו",
      nameNikud: "סְתָיו",
      gender: "female",
      avatar: "👧🏻",
      welcomeId: "welcome-stav"
    },
    tomer: {
      id: "tomer",
      name: "תומר",
      nameNikud: "תֹּמֶר",
      gender: "male",
      avatar: "👦🏻",
      welcomeId: "welcome-tomer"
    }
  };

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      return fallback;
    }
  }

  function getProfile() {
    const saved = readJson(STORAGE_KEY, null);
    if (!saved || !CHILDREN[saved.id]) return null;
    return CHILDREN[saved.id];
  }

  function setProfile(childId) {
    if (!CHILDREN[childId]) throw new Error("Unknown child");
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ id: childId, savedAt: new Date().toISOString() }));
    return CHILDREN[childId];
  }

  function clearProfile() {
    localStorage.removeItem(STORAGE_KEY);
  }

  function getPin() {
    return localStorage.getItem(PIN_KEY) || DEFAULT_PIN;
  }

  function setPin(pin) {
    const clean = String(pin || "").trim();
    if (!/^\d{4}$/.test(clean)) throw new Error("PIN must be 4 digits");
    localStorage.setItem(PIN_KEY, clean);
  }

  function checkPin(pin) {
    return String(pin || "") === getPin();
  }

  function genderKey(profile) {
    return profile && profile.gender === "female" ? "female" : "male";
  }

  global.LimudProfile = {
    CHILDREN,
    DEFAULT_PIN,
    getProfile,
    setProfile,
    clearProfile,
    getPin,
    setPin,
    checkPin,
    genderKey
  };
})(window);
