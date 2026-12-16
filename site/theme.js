(function () {
  // test for a theme in the URL, otherwise use the current month to determine the theme.
  const chosenTheme = new URLSearchParams(location.search).get('theme');
  const month = new Date().getMonth(); // 0 = january, 11 = december
  let theme = chosenTheme;

  if (!theme) {
    if (month === 11) {
      theme = 'christmas';
    } else if (month === 0 || month === 1) {
      theme = 'winter';
    } else if (month === 2 || month === 3 || month === 4) {
      theme = 'spring';
    } else if (month === 5 || month === 6 || month === 7) {
      theme = 'summer';
    } else {
      theme = 'fall';
    }
  }

  // Makes snow. amount = number of flakes, speed = seconds it takes for a flake to fall.
  function makeSymbolFall(amount, speed, symbol) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const snow = document.createElement('div');
    snow.className = 'snow';
    snow.setAttribute('aria-hidden', 'true');

    for (let i = 0; i < amount; i++) {
      const f = document.createElement('i');
      f.textContent = symbol || '❄';
      f.style.left = `${Math.random() * 100}vw`;
      f.style.fontSize = `${8 + Math.random() * 12}px`;
      f.style.opacity = 0.4 + Math.random() * 0.6;
      f.style.animationDuration = `${speed + Math.random() * speed}s`;
      f.style.animationDelay = `${-Math.random() * speed * 2}s`;
      f.style.setProperty('--drift', `${Math.random() * 80 - 40}px`);
      snow.appendChild(f);
    }

    document.body.appendChild(snow);
  }

  if (theme === 'christmas') {
    document.documentElement.classList.add('christmas');
    makeSymbolFall(40, 6);
  } else if (theme === 'winter') {
    document.documentElement.classList.add('winter');
    makeSymbolFall(15, 12); // Færre og langsommere fnug
  } else if (theme === 'fall') {
    document.documentElement.classList.add('fall');
    makeSymbolFall(5, 10, '🍂');
  } else if (theme === 'spring') {
    document.documentElement.classList.add('spring');

    // A small bouquet in each corner.
    [['tl', '🌷🌸🌼'], ['tr', '🌼🌸🌷'], ['bl', '🌸🌷'], ['br', '🌷🌼']]
      .forEach(([corner, flowers]) => {
        const d = document.createElement('div');
        d.className = `flower ${corner}`;
        d.setAttribute('aria-hidden', 'true');
        d.textContent = flowers;
        document.body.appendChild(d);
      });
  } else if (theme === 'summer') {
    document.documentElement.classList.add('summer');

    [['tl', '😎'], ['tr', '☀️'], ['bl', '🏖️🌊'], ['br', '🌊🏖️']]
      .forEach(([corner, symbol]) => {
        const d = document.createElement('div');
        d.className = `flower ${corner}${symbol === '☀️' ? ' sun' : ''}`;
        d.setAttribute('aria-hidden', 'true');
        d.textContent = symbol;
        document.body.appendChild(d);
      });
  }
})();