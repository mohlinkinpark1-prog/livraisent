-- phpMyAdmin SQL Dump
-- version 4.9.5
SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET NAMES utf8mb4;

CREATE TABLE `categories` (
  `id` int(11) NOT NULL,
  `libelle` varchar(100) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `categories` (`id`, `libelle`) VALUES
(1, 'Épicerie'),
(2, 'Boissons');

CREATE TABLE `produits` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `code_barre` varchar(20) DEFAULT NULL,
  `nom_produit` varchar(255) NOT NULL,
  `prix_achat` decimal(10,2) DEFAULT '0.00',
  `prix_vente` decimal(10,2) NOT NULL,
  `quantite` int(11) DEFAULT 0,
  `description` text,
  PRIMARY KEY (`id`),
  KEY `idx_code` (`code_barre`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO `produits` VALUES (1,'6130000000017','Jus Ramy 1 L',110.00,150.00,24,'Orange, pomme; mangue'),(2,NULL,'Biscuit l\'Bimo',30.00,45.00,0,NULL),(3,'6130000000031','Eau Ifri 1,5 L',25.00,40.00,60,'Pack \"6\"');
