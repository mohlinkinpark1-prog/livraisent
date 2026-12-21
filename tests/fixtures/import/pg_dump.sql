--
-- PostgreSQL database dump
--
CREATE TABLE public.articles (
    id integer NOT NULL,
    designation character varying(200),
    prix_ht numeric(10,2),
    prix_ttc numeric(10,2),
    stock integer
);

COPY public.articles (id, designation, prix_ht, prix_ttc, stock) FROM stdin;
1	Couscous Sim 1 kg	150.00	178.50	9
2	Café Facto 250 g	210.00	249.90	0
3	Sucre 1 kg	\N	95.00	30
\.
