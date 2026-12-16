(function () {
  if (new Date().getMonth() !== 11) return;          // kun december (JavaScript tæller fra 0, så 11 = december)
  document.documentElement.classList.add('jul');      // sætter et "jul"-mærke på siden, så CSS kan skifte farver

  // Respektér folk, der har slået animationer fra i Windows (fx pga. køresyge)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const sne = document.createElement('div');          // en usynlig "glasplade" over hele siden
  sne.className = 'snow';
  sne.setAttribute('aria-hidden', 'true');            // skærmlæsere skal ikke læse 40 snefnug op

  for (let i = 0; i < 40; i++) {                      // 40 snefnug
    const f = document.createElement('i');
    f.textContent = '❄';
    f.style.left = Math.random() * 100 + 'vw';                    // tilfældig plads på tværs
    f.style.fontSize = 8 + Math.random() * 14 + 'px';             // tilfældig størrelse
    f.style.opacity = 0.4 + Math.random() * 0.6;                  // nogle svagere end andre
    f.style.animationDuration = 6 + Math.random() * 8 + 's';      // nogle falder hurtigere
    f.style.animationDelay = -Math.random() * 14 + 's';           // så de ikke starter samtidig
    f.style.setProperty('--drift', Math.random() * 80 - 40 + 'px'); // lidt vind til siden
    sne.appendChild(f);
  }
  document.body.appendChild(sne);
})();