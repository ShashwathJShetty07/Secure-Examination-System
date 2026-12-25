(function () {
  const timerEl = document.getElementById('timer');
  const endAt = document.getElementById('endAt')?.value;
  const form = document.getElementById('examForm');
  const examId = document.getElementById('examId')?.value;
  const maxSwitches = Number(document.getElementById('maxSwitches')?.value || 3);

  if (!form || !endAt) return;

  document.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });

  function format(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }

  const timer = setInterval(() => {
    const diff = new Date(endAt).getTime() - Date.now();
    timerEl.textContent = format(diff);
    if (diff <= 0) {
      clearInterval(timer);
      form.submit();
    }
  }, 1000);

  let sent = false;
  async function notifyTabSwitch() {
    if (sent) return;
    try {
      const response = await fetch(`/student/exam/${examId}/cheat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'visibility_change' })
      });
      const data = await response.json();
      if (data.submitted) {
        sent = true;
        alert('Exam auto-submitted due to suspicious activity.');
        window.location.href = '/student';
      } else if (data.count) {
        const left = Math.max(0, maxSwitches - data.count);
        alert(`Warning: tab switching detected. Remaining chances: ${left}`);
      }
    } catch (e) {
      console.error(e);
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      notifyTabSwitch();
    }
  });
})();
