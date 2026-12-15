import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';

const source = await readFile(new URL('../src/hooks/useScrollReveal.js', import.meta.url), 'utf8');
function classes() {
    const values = new Set();
    return {add: value => values.add(value), remove: value => values.delete(value), contains: value => values.has(value)};
}
function environment(reduced = false) {
    const element = {classList: classes()};
    const elements = [element];
    const root = {classList: classes(), querySelectorAll: () => elements, addEventListener() {}, removeEventListener() {}};
    const observers = [];
    let additions;
    let cleanup;
    let changeMotion;
    const preference = {matches: reduced, addEventListener: (_name, listener) => {changeMotion = listener;}, removeEventListener() {}};
    class Intersection {
        constructor(callback) {this.callback = callback; this.targets = new Set(); observers.push(this);}
        observe(target) {this.targets.add(target);}
        unobserve(target) {this.targets.delete(target);}
        disconnect() {this.targets.clear();}
    }
    class Mutations {
        constructor(callback) {additions = callback;}
        observe() {}
        disconnect() {}
    }
    const mount = new Function('useEffect', 'window', 'IntersectionObserver', 'MutationObserver',
        source.replace("import {useEffect} from 'react';", '').replace('export default ', '') + '; return useScrollReveal;'
    )(effect => {cleanup = effect();}, {IntersectionObserver: Intersection, matchMedia: () => preference}, Intersection, Mutations);
    mount({current: root});
    return {root, element, elements, observers, preference, additions: () => additions(), change: () => changeMotion(), cleanup: () => cleanup()};
}

test('one shared observer reveals async cards once and stops for reduced motion', () => {
    const scene = environment();
    const observer = scene.observers[0];
    assert.equal(scene.observers.length, 1);
    assert.equal(scene.root.classList.contains('reveal-ready'), true);
    assert.equal(observer.targets.has(scene.element), true);
    observer.callback([{isIntersecting: true, target: scene.element}]);
    assert.equal(scene.element.classList.contains('is-visible'), true);
    assert.equal(observer.targets.has(scene.element), false);
    const card = {classList: classes()};
    scene.elements.push(card);
    scene.additions();
    assert.equal(observer.targets.has(card), true);
    assert.equal(scene.observers.length, 1);
    scene.preference.matches = true;
    scene.change();
    assert.equal(scene.root.classList.contains('reveal-ready'), false);
    assert.equal(observer.targets.size, 0);
    scene.cleanup();
});

test('reduced motion shows both initial and later content immediately', () => {
    const scene = environment(true);
    scene.elements.push({classList: classes()});
    scene.additions();
    assert.equal(scene.root.classList.contains('reveal-ready'), false);
    assert.equal(scene.observers[0].targets.size, 0);
    scene.cleanup();
});
