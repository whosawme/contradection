// src/samples.js — sample texts for the page and the CLI.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.Contradection = Object.assign(root.Contradection || {}, factory());
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';
    const SAMPLES = {
        zoo: {
            label: 'zoo',
            text: 'Zoos are cruel to animals, the activist said. The keepers insist the zoo is nice and gentle. The lion enclosure is spacious and clean. Visitors said it was cramped and dirty. The elephants seem happy and calm. One keeper admitted they are not happy in winter. The penguins are healthy. The vet said the penguins were sick last spring. Tickets are cheap for children. A parent complained that the tickets were expensive. The zoo is quiet in the morning. By noon it is loud and crowded.',
        },
        weather: {
            label: 'weather report',
            text: 'Today it will be raining all day. The pavement of the driveway today is so hot and dry. The garden looks green and healthy.',
        },
        witness: {
            label: 'witness statement',
            text: 'John Smith arrived at the bank at noon. He was calm and quiet. The manager said that John was nervous and loud. The vault was locked when we checked. Later the guard said it was open the whole afternoon. John was alone. His brother waited outside in a red car. The car was empty.',
        },
        review: {
            label: 'product review',
            text: 'The laptop is light and fast. It runs quietly, and the screen is bright. After a week it was heavy to carry. The battery is reliable. Honestly the battery was unreliable on long trips. The keyboard feels solid.',
        },
        story: {
            label: 'short story',
            text: 'Mary bought an old house by the sea. It was cheap and spacious. Her sister visited in the summer and she was happy there. The house was expensive, Mary told her friends. The rooms felt cramped. Mary was not happy that summer.',
        },
    };
    return { SAMPLES };
}));
