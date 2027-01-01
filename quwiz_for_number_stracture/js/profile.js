(function (global) {
  const STORAGE_KEY = "mivne.profile.v1";
  const CUSTOM_KEY = "mivne.customProfiles.v1";
  const PIN_KEY = "mivne.parentPin.v1";
  const DEFAULT_PIN = "1234";

  const CHILDREN = {
    stav: {
      id: "stav",
      name: "סתיו",
      nameNikud: "סְתָיו",
      gender: "female",
      avatar: "👧🏻",
      welcomeId: "welcome-stav",
      builtIn: true
    },
    tomer: {
      id: "tomer",
      name: "תומר",
      nameNikud: "תֹּמֶר",
      gender: "male",
      avatar: "👦🏻",
      welcomeId: "welcome-tomer",
      builtIn: true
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

  function customProfiles() {
    const list = readJson(CUSTOM_KEY, []);
    return Array.isArray(list) ? list : [];
  }

  function saveCustomProfiles(list) {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(list));
  }

  function findProfile(id) {
    if (!id) return null;
    if (CHILDREN[id]) return CHILDREN[id];
    return customProfiles().find(function (item) { return item.id === id; }) || null;
  }

  function allProfiles() {
    return [CHILDREN.stav, CHILDREN.tomer].concat(customProfiles());
  }

  function getProfile() {
    const saved = readJson(STORAGE_KEY, null);
    if (!saved || !saved.id) return null;
    return findProfile(saved.id);
  }

  function setProfile(childId) {
    const profile = findProfile(childId);
    if (!profile) throw new Error("Unknown child");
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ id: childId, savedAt: new Date().toISOString() }));
    return profile;
  }

  function addCustomProfile(name, gender) {
    const clean = String(name || "").trim();
    if (!clean) throw new Error("Name is required");
    if (gender !== "female" && gender !== "male") throw new Error("Gender is required");
    const profile = {
      id: "kid-" + Date.now() + "-" + Math.random().toString(16).slice(2, 8),
      name: clean,
      nameNikud: clean,
      gender: gender,
      avatar: gender === "female" ? "👧🏻" : "👦🏻",
      welcomeId: gender === "female" ? "welcome-girl" : "welcome-boy",
      builtIn: false
    };
    const list = customProfiles();
    list.push(profile);
    saveCustomProfiles(list);
    return profile;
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

  function welcomeLine(profile) {
    if (!profile) return { id: "welcome-boy", text: "שלום! בוא נתרגל מבנה עשרוני." };
    if (profile.id === "stav") return { id: "welcome-stav", text: "שלום סתיו! בואי נתרגל מבנה עשרוני." };
    if (profile.id === "tomer") return { id: "welcome-tomer", text: "שלום תומר! בוא נתרגל מבנה עשרוני." };
    if (profile.gender === "female") {
      return { id: "welcome-girl", text: "שלום " + profile.name + "! בואי נתרגל מבנה עשרוני." };
    }
    return { id: "welcome-boy", text: "שלום " + profile.name + "! בוא נתרגל מבנה עשרוני." };
  }

  global.LimudProfile = {
    CHILDREN,
    DEFAULT_PIN,
    getProfile,
    setProfile,
    addCustomProfile,
    allProfiles,
    findProfile,
    clearProfile,
    getPin,
    setPin,
    checkPin,
    genderKey,
    welcomeLine
  };
})(window);
