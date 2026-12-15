import {useId, useState} from 'react';

function FAQItem({question, answer}) {
    const id = useId();
    const [open, setOpen] = useState(false);
    return (
        <article className="faq-item">
            <h3>
                <button className="faq-question" type="button" id={id + '-question'} aria-expanded={open} aria-controls={id + '-answer'} onClick={() => setOpen(value => !value)}>
                    <span>{question}</span><span className="faq-toggle" aria-hidden="true">{open ? '−' : '+'}</span>
                </button>
            </h3>
            <div id={id + '-answer'} className={`faq-panel ${open ? 'is-open' : ''}`} aria-labelledby={id + '-question'} aria-hidden={!open} inert={!open}>
                <div className="faq-panel-inner"><div className="faq-answer">{answer}</div></div>
            </div>
        </article>
    );
}

export default function FAQAccordion({questions}) {
    return <div className="faq-items">{questions.map(item => <FAQItem key={item.question} {...item}/>)}</div>;
}
