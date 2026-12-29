import { characterAgeDays, characterAgeLabel } from '../../../shared/character-age';

export function setCharacterAgeElement(element, createdAt, compact = false) {
    element.replaceChildren(); element.dir = 'rtl';
    if (!compact) {
        const caption = document.createElement('span');caption.textContent = 'גיל הדמות: ';
        element.append(caption);
    }
    const value = document.createElement('span');value.className = 'character-age-value';value.dir = 'rtl';
    const days = characterAgeDays(createdAt);
    if (days === null) value.textContent = 'לא ידוע';
    else {
        const number = document.createElement('bdi');number.dir = 'ltr';number.className = 'character-age-number';
        number.textContent = days.toLocaleString('he-IL');
        const unit = document.createElement('span');unit.className = 'character-age-unit';unit.textContent = 'ימים';
        value.append(number, document.createTextNode(' '), unit);
    }
    element.append(value);
}

export function createCharacterAgeLabel(scene, x, y, createdAt, style) {
    const group = scene.add.container(x, y);
    const number = scene.add.text(0, 0, '', style).setOrigin(.5);
    const unit = scene.add.text(0, 0, 'ימים', style).setOrigin(.5);
    group.add([number, unit]);
    group.numberLabel = number;group.unitLabel = unit;
    let date;
    group.setCreatedAt = value => {
        date = value;const days = characterAgeDays(value);
        number.setVisible(days !== null);
        unit.setText(days === null ? 'לא ידוע' : 'ימים');
        if (days === null) unit.setPosition(0, 0);
        else {
            number.setText(days.toLocaleString('he-IL'));
            const gap = 5, width = number.width + gap + unit.width;
            // Hebrew is read from the right: numeric age first, then "days".
            // Separate text objects make that order independent of Canvas BiDi.
            number.setPosition(width / 2 - number.width / 2, 0);
            unit.setPosition(-width / 2 + unit.width / 2, 0);
        }
        return group;
    };
    Object.defineProperty(group, 'text', { get: () => characterAgeLabel(date, true) });
    return group.setCreatedAt(createdAt);
}
