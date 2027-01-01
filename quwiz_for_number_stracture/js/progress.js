(function (global) {
  const STORAGE_KEY = "mivne.progress.v1";

  function emptyStore() {
    return { sessions: [], attempts: [], learnCompletions: [] };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyStore();
      const parsed = JSON.parse(raw);
      return {
        sessions: parsed.sessions || [],
        attempts: parsed.attempts || [],
        learnCompletions: parsed.learnCompletions || []
      };
    } catch (err) {
      return emptyStore();
    }
  }

  function save(store) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  }

  function uid(prefix) {
    return prefix + "-" + Date.now() + "-" + Math.random().toString(16).slice(2);
  }

  function startSession(profile, lessonId) {
    const store = load();
    const session = {
      id: uid("session"),
      childId: profile.id,
      childName: profile.name,
      lessonId: lessonId,
      startedAt: new Date().toISOString(),
      endedAt: null,
      score: 0,
      total: 0,
      durationMs: 0
    };
    store.sessions.push(session);
    save(store);
    return session;
  }

  function finishSession(sessionId, score, total, startedAtMs) {
    const store = load();
    const session = store.sessions.find(function (item) { return item.id === sessionId; });
    if (!session) return null;
    session.endedAt = new Date().toISOString();
    session.score = score;
    session.total = total;
    session.durationMs = Math.max(0, Date.now() - startedAtMs);
    save(store);
    return session;
  }

  function recordAttempt(entry) {
    const store = load();
    store.attempts.push({
      id: uid("attempt"),
      timestamp: new Date().toISOString(),
      childId: entry.childId,
      sessionId: entry.sessionId,
      lessonId: entry.lessonId,
      questionId: entry.questionId,
      fact: entry.fact,
      selected: entry.selected,
      answer: entry.answer,
      correct: !!entry.correct,
      firstTry: !!entry.firstTry,
      tries: entry.tries || 1,
      hintUsed: !!entry.hintUsed,
      voiceUsed: !!entry.voiceUsed,
      timeMs: entry.timeMs || 0
    });
    save(store);
  }

  function recordLearnCompletion(profile, lessonId, exampleId) {
    const store = load();
    store.learnCompletions.push({
      id: uid("learn"),
      timestamp: new Date().toISOString(),
      childId: profile.id,
      lessonId: lessonId,
      exampleId: exampleId
    });
    save(store);
  }

  function childHistory(childId) {
    const store = load();
    return {
      sessions: store.sessions.filter(function (s) { return s.childId === childId; }),
      attempts: store.attempts.filter(function (a) { return a.childId === childId; }),
      learnCompletions: store.learnCompletions.filter(function (a) { return a.childId === childId; })
    };
  }

  function weakFacts(childId) {
    const attempts = childHistory(childId).attempts;
    const misses = {};
    attempts.forEach(function (attempt) {
      if (!attempt.firstTry) {
        misses[attempt.fact] = (misses[attempt.fact] || 0) + 1;
      }
    });
    return Object.keys(misses)
      .sort(function (a, b) { return misses[b] - misses[a]; })
      .map(function (fact) { return { fact: fact, misses: misses[fact] }; });
  }

  function lastSession(childId) {
    const sessions = childHistory(childId).sessions.filter(function (s) { return s.endedAt; });
    return sessions.length ? sessions[sessions.length - 1] : null;
  }

  function hasFinishedQuiz(childId, lessonId) {
    return childHistory(childId).sessions.some(function (session) {
      return session.lessonId === lessonId && !!session.endedAt;
    });
  }

  function hasFinishedLearnExample(childId, lessonId, exampleId) {
    return childHistory(childId).learnCompletions.some(function (item) {
      return item.lessonId === lessonId && item.exampleId === exampleId;
    });
  }

  function exportPayload(profile) {
    const history = childHistory(profile.id);
    return {
      exportedAt: new Date().toISOString(),
      child: {
        id: profile.id,
        name: profile.name,
        gender: profile.gender
      },
      lastSession: lastSession(profile.id),
      weakFacts: weakFacts(profile.id),
      history: history
    };
  }

  function toCsv(profile) {
    const history = childHistory(profile.id);
    const rows = [
      ["type", "timestamp", "child", "lesson", "question", "fact", "selected", "answer", "correct", "firstTry", "tries", "hintUsed", "voiceUsed", "timeMs", "score", "total"]
    ];
    history.attempts.forEach(function (a) {
      rows.push([
        "attempt", a.timestamp, profile.name, a.lessonId, a.questionId, a.fact,
        a.selected, a.answer, a.correct, a.firstTry, a.tries, a.hintUsed, a.voiceUsed, a.timeMs, "", ""
      ]);
    });
    history.sessions.forEach(function (s) {
      rows.push([
        "session", s.endedAt || s.startedAt, profile.name, s.lessonId, "", "",
        "", "", "", "", "", "", "", s.durationMs, s.score, s.total
      ]);
    });
    return rows.map(function (row) {
      return row.map(function (cell) {
        const text = String(cell == null ? "" : cell);
        return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
      }).join(",");
    }).join("\n");
  }

  function mailSummary(profile) {
    const last = lastSession(profile.id);
    const weak = weakFacts(profile.id).slice(0, 5).map(function (item) { return item.fact; });
    const lines = [
      "תרגול מבנה עשרוני — " + profile.name,
      last ? ("ציון אחרון: " + last.score + " מתוך " + last.total) : "עדיין אין חידון שהסתיים",
      weak.length ? ("עובדות לחיזוק: " + weak.join(", ")) : "אין עובדות חלשות כרגע"
    ];
    return lines.join("\n");
  }

  global.LimudProgress = {
    load,
    startSession,
    finishSession,
    recordAttempt,
    recordLearnCompletion,
    childHistory,
    weakFacts,
    lastSession,
    hasFinishedQuiz,
    hasFinishedLearnExample,
    exportPayload,
    toCsv,
    mailSummary
  };
})(window);
