import {useEffect, useId, useRef, useState} from 'react';
import {Quote} from 'lucide-react';
import {lobbyPhoto} from '../assets/workspaces/homepagePhotos.js';
import aaravPortrait from '../assets/testimonials/aarav-desai.webp';
import nishaPortrait from '../assets/testimonials/nisha-shah.webp';
import rohanPortrait from '../assets/testimonials/rohan-mehta.webp';
import meeraPortrait from '../assets/testimonials/meera-patel.webp';

const testimonials = [
    {
        id: 'aarav',
        author: 'Aarav Desai',
        role: 'Founder & Creative Director',
        company: 'Northline Design Studio',
        portrait: aaravPortrait,
        sample: true,
        quote: 'When we started looking for a studio, we needed more than a row of desks. We wanted somewhere our small team could concentrate, share ideas, and feel comfortable welcoming a client. Having the space, capacity, and facilities laid out clearly made it easier to understand our options. A private cabin gives us a little room of our own, while keeping us connected to the energy of a shared workplace.'
    },
    {
        id: 'nisha',
        author: 'Nisha Shah',
        role: 'Operations Lead',
        company: 'Sprout Product Lab',
        portrait: nishaPortrait,
        sample: true,
        quote: 'Our team’s days rarely look the same. Some need quiet, independent work; others need everyone around the same table. Seeing the practical details together helps us plan a setting that fits the day. It feels more considered, with less time spent going back and forth about the basics.'
    },
    {
        id: 'rohan',
        author: 'Rohan Mehta',
        role: 'Independent Consultant',
        company: 'Strategy & Research',
        portrait: rohanPortrait,
        sample: true,
        quote: 'As an independent consultant, I value a calm desk, reliable essentials, and a professional place to meet. Being able to compare the room, the facilities, and the published hourly rate helps me make a confident choice. It gives the workday a clearer starting point.'
    },
    {
        id: 'meera',
        author: 'Meera Patel',
        role: 'Client Services Lead',
        company: 'Studio Forward',
        portrait: meeraPortrait,
        sample: true,
        quote: 'A good meeting room helps everyone arrive ready to talk. We look for comfortable seating, enough space, and the equipment our conversation needs. Having those details in one place makes it easier to focus on our clients and leave with useful next steps.'
    },
];
const storyCount = testimonials.length;
const repeatedStories = [...testimonials, ...testimonials, ...testimonials];
const normalizedPosition = position => storyCount + ((position - storyCount) % storyCount + storyCount) % storyCount;
const viewportColumns = () => window.matchMedia('(min-width: 1024px)').matches ? 3 : window.matchMedia('(min-width: 640px)').matches ? 2 : 1;

export default function HomepageTestimonials() {
    const [slide, setSlide] = useState({position: storyCount, instant: false, direction: 1});
    const [columns, setColumns] = useState(viewportColumns);
    const [reduced, setReduced] = useState(true);
    const [visible, setVisible] = useState(() => !document.hidden);
    const windowRef = useRef(null);
    const touchStart = useRef(null);
    const id = useId();
    const firstStory = normalizedPosition(slide.position) - storyCount;

    useEffect(() => {
        const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
        const desktop = window.matchMedia('(min-width: 1024px)');
        const tablet = window.matchMedia('(min-width: 640px)');

        function syncMotion() {
            setReduced(preference.matches);
        }

        function syncVisibility() {
            setVisible(!document.hidden);
        }

        function syncColumns() {
            setColumns(desktop.matches ? 3 : tablet.matches ? 2 : 1);
            setSlide(current => ({...current, position: normalizedPosition(current.position), instant: true}));
        }

        syncMotion();
        syncVisibility();
        preference.addEventListener('change', syncMotion);
        desktop.addEventListener('change', syncColumns);
        tablet.addEventListener('change', syncColumns);
        document.addEventListener('visibilitychange', syncVisibility);
        return () => {
            preference.removeEventListener('change', syncMotion);
            desktop.removeEventListener('change', syncColumns);
            tablet.removeEventListener('change', syncColumns);
            document.removeEventListener('visibilitychange', syncVisibility);
        };
    }, []);

    useEffect(() => {
        if (reduced || !visible) return;
        const timer = window.setInterval(() => {
            setSlide(current => {
                const position = normalizedPosition(current.position);
                const story = position - storyCount;
                const direction = story === 0 ? 1 : story === storyCount - 1 ? -1 : current.direction;
                return {position: position + direction, instant: false, direction};
            });
        }, 3000);
        return () => clearInterval(timer);
    }, [reduced, visible]);

    useEffect(() => {
        if (!slide.instant) return;
        let secondFrame;
        const firstFrame = requestAnimationFrame(() => {
            secondFrame = requestAnimationFrame(() => setSlide(current => ({...current, instant: false})));
        });
        return () => {
            cancelAnimationFrame(firstFrame);
            if (secondFrame) cancelAnimationFrame(secondFrame);
        };
    }, [slide.instant]);

    function moveBy(direction) {
        setSlide(current => ({
            position: reduced ? normalizedPosition(current.position + direction) : current.position + direction,
            instant: reduced,
            direction
        }));
    }

    function selectStory(index) {
        if (firstStory === index) return;
        setSlide({position: storyCount + index, instant: reduced, direction: index === storyCount - 1 ? -1 : 1});
    }

    function finishTransition(event) {
        if (event.target !== event.currentTarget || event.propertyName !== 'transform') return;
        setSlide(current => current.position < storyCount || current.position >= storyCount * 2 ? {
            ...current,
            position: normalizedPosition(current.position),
            instant: true
        } : current);
    }

    function keyDown(event) {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        if (event.key === 'Home' || event.key === 'End') selectStory(event.key === 'Home' ? 0 : storyCount - 1);
        else moveBy(event.key === 'ArrowRight' ? 1 : -1);
    }

    return <section id="testimonials" className="ref-testimonials" aria-labelledby="testimonials-heading">
        <div className="ref-testimonials-backdrop" aria-hidden="true"><img src={lobbyPhoto.src}
                                                                           srcSet={lobbyPhoto.srcSet} sizes="100vw"
                                                                           width={lobbyPhoto.width}
                                                                           height={lobbyPhoto.height} alt=""
                                                                           loading="lazy" decoding="async"/></div>
        <div className="ref-wrap">
            <div className="ref-testimonials-heading" data-reveal>
                <p className="ref-eyebrow">Client testimonials</p>
                <h2 id="testimonials-heading" className="ref-title">Words of appreciation<br/>from <em>our
                    community.</em></h2>
                {testimonials.some(story => story.sample)}
            </div>
            <div className="ref-testimonials-carousel" role="region" aria-roledescription="carousel"
                 aria-label="Client stories" tabIndex={0} data-reveal
                 style={{'--testimonial-columns': columns, '--testimonial-position': slide.position}}
                 onKeyDown={keyDown}>
                <div className="ref-testimonials-window" ref={windowRef} id={id + '-stories'}
                     onPointerDown={event => {
                         if (event.pointerType === 'touch') touchStart.current = {x: event.clientX, y: event.clientY};
                     }}
                     onPointerUp={event => {
                         const start = touchStart.current;
                         touchStart.current = null;
                         if (!start) return;
                         const distance = event.clientX - start.x;
                         if (Math.abs(distance) > 45 && Math.abs(distance) > Math.abs(event.clientY - start.y)) moveBy(distance < 0 ? 1 : -1);
                     }} onPointerCancel={() => {
                    touchStart.current = null;
                }}>
                    <div className={'ref-testimonials-track' + (slide.instant ? ' is-resetting' : '')}
                         onTransitionEnd={finishTransition}>
                        {repeatedStories.map((story, slot) => {
                            const shown = slot >= slide.position && slot < slide.position + columns;
                            return <figure className="ref-testimonial" key={`${story.id}-${slot}`}
                                           data-tone={slot % 2 ? 'paper' : 'mint'} aria-hidden={!shown} inert={!shown}>
                                <div className="ref-testimonial-bubble">
                                    <div className="ref-testimonial-top"><Quote size={34} strokeWidth={1.25}
                                                                                aria-hidden="true"/>
                                    </div>
                                    <blockquote><p>{story.quote}</p></blockquote>
                                </div>
                                <figcaption>
                                    <img className="ref-testimonial-portrait" src={story.portrait} width="256"
                                         height="256"
                                         alt={story.sample ? `AI-generated sample portrait of ${story.author}` : story.author}
                                         loading="lazy" decoding="async" draggable={false}/>
                                    <strong>{story.author}</strong><span>{story.role}</span><span
                                    className="ref-testimonial-company">{story.company}</span>
                                </figcaption>
                            </figure>;
                        })}
                    </div>
                </div>
                <div className="ref-testimonials-controls" role="group" aria-label="Choose a client story">
                    {testimonials.map((story, index) => <button type="button" key={story.id}
                                                                aria-label={`Show stories starting with ${story.author}`}
                                                                aria-pressed={index === firstStory}
                                                                aria-controls={id + '-stories'}
                                                                onClick={() => selectStory(index)}><span
                        aria-hidden="true"/></button>)}
                </div>
            </div>
        </div>
    </section>;
}
