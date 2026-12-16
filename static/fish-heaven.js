/* Adapted from Ocean_Adventures' Leaderboard Aquarium. */
function createFishHeaven(lanes) {
  const laneNames = ['Champion lane', 'Silver lane', 'Bronze lane', 'VIP lane'];
  // Keep the record in this tab. The drawings come from the current roster.
  let bestScore = -1;

  function show(crew) {
    const ranked = [...crew].sort((a, b) => b.score - a.score);
    const champion = ranked[0];
    const newRecord = champion.score > bestScore;
    bestScore = Math.max(bestScore, champion.score);

    lanes.replaceChildren(...ranked.map((fish, index) => {
      const lane = document.createElement('li');
      const label = document.createElement('div');
      label.className = 'heaven-rank';
      label.textContent = `#${index + 1} ${laneNames[index]}`;

      const result = document.createElement('div');
      result.className = 'fish-score-tag';
      result.textContent = `${fish.name} · ${fish.score.toLocaleString()} pts`;

      const swimmer = document.createElement('div');
      swimmer.className = 'heaven-swimmer';
      const image = document.createElement('img');
      image.src = fish.image;
      image.alt = '';
      image.className = 'heaven-fish-image';
      swimmer.append(result, image);

      if (index === 0 && newRecord) {
        swimmer.classList.add('heaven-champion-arrival');
        const hawk = document.createElement('img');
        hawk.src = '/static/sea-hawk.svg';
        hawk.alt = '';
        hawk.className = 'heaven-hawk';
        swimmer.append(hawk);
      }

      lane.append(label, swimmer);
      return lane;
    }));
    lanes.hidden = false;
    const score = champion.score.toLocaleString();
    return newRecord
      ? `New high score! The Sea Hawk brings ${champion.name} to the champion lane with ${score} points.`
      : `${champion.name} leads this round with ${score} points.`;
  }

  return {
    show,
    clear() {
      lanes.hidden = true;
      lanes.replaceChildren();
    }
  };
}
