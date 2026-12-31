const theme = document.getElementById('theme');
try { if (localStorage.getItem('crow_public_theme') === 'light') document.documentElement.classList.add('light'); } catch {}
theme.addEventListener('click', () => {
  const light = document.documentElement.classList.toggle('light');
  try { localStorage.setItem('crow_public_theme', light ? 'light' : 'dark'); } catch {}
  theme.setAttribute('aria-label', light ? 'Switch to dark theme' : 'Switch to light theme');
});
const filter = document.getElementById('filter');
filter.addEventListener('input', () => {
  const query = filter.value.trim().toLowerCase();
  let count = 0;
  document.querySelectorAll('.spaces article').forEach(card => {
    card.hidden = !card.textContent.toLowerCase().includes(query);
    if (!card.hidden) count++;
  });
  document.getElementById('no-match').hidden = count > 0;
});
