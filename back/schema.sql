-- ==============================================================
-- Base de Datos: creme_patisserie
-- Crème Pâtisserie - Tienda y Panel de Administración
-- ==============================================================

CREATE DATABASE IF NOT EXISTS `creme_patisserie` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `creme_patisserie`;

-- 1. USUARIOS
CREATE TABLE IF NOT EXISTS `usuarios` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `nombre` VARCHAR(255) NOT NULL,
  `correo` VARCHAR(255) NOT NULL UNIQUE,
  `password` VARCHAR(255) NOT NULL,
  `telefono` VARCHAR(50) DEFAULT '',
  `rol` ENUM('cliente', 'admin') DEFAULT 'cliente',
  `creado_en` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 2. PRODUCTOS
CREATE TABLE IF NOT EXISTS `productos` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `slug` VARCHAR(255) NOT NULL UNIQUE,
  `codigo` VARCHAR(50) NOT NULL,
  `nombre` VARCHAR(255) NOT NULL,
  `descripcion` TEXT,
  `precio` DECIMAL(10,2) NOT NULL,
  `imagen` TEXT,
  `notas` TEXT,
  `activo` TINYINT(1) DEFAULT 1,
  `creado_en` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 3. CLIENTES
CREATE TABLE IF NOT EXISTS `clientes` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `codigo` VARCHAR(50) NOT NULL,
  `nombre` VARCHAR(255) NOT NULL,
  `telefono` VARCHAR(50) DEFAULT '',
  `correo` VARCHAR(255) DEFAULT '',
  `ultimo_pedido` DATETIME DEFAULT NULL,
  `estado` VARCHAR(50) DEFAULT 'Activo'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. PEDIDOS
CREATE TABLE IF NOT EXISTS `pedidos` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `cliente` VARCHAR(255) NOT NULL,
  `telefono` VARCHAR(50) DEFAULT '',
  `pastel` TEXT NOT NULL,
  `fecha_entrega` DATE DEFAULT NULL,
  `horario_entrega` VARCHAR(100) DEFAULT '14:00 - 16:00',
  `modalidad` VARCHAR(100) DEFAULT 'Recolección',
  `direccion` TEXT,
  `dedicatoria` TEXT,
  `metodo_pago` VARCHAR(100) DEFAULT 'Transferencia',
  `total` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  `estado` VARCHAR(50) DEFAULT 'Pendiente',
  `creado_en` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 5. PEDIDO_DETALLES
CREATE TABLE IF NOT EXISTS `pedido_detalles` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `pedido_id` INT NOT NULL,
  `producto_id` INT DEFAULT NULL,
  `nombre_pastel` VARCHAR(255) NOT NULL,
  `cantidad` INT NOT NULL DEFAULT 1,
  `precio_unitario` DECIMAL(10,2) NOT NULL,
  `subtotal` DECIMAL(10,2) NOT NULL,
  FOREIGN KEY (`pedido_id`) REFERENCES `pedidos`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 6. VENTAS
CREATE TABLE IF NOT EXISTS `ventas` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `folio` VARCHAR(50) NOT NULL,
  `cliente` VARCHAR(255) NOT NULL,
  `producto` TEXT NOT NULL,
  `fecha` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `total` DECIMAL(10,2) NOT NULL,
  `metodo_pago` VARCHAR(100) DEFAULT 'Transferencia'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 7. TICKETS
CREATE TABLE IF NOT EXISTS `tickets` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `folio` VARCHAR(50) NOT NULL,
  `venta` VARCHAR(50) NOT NULL,
  `cliente` VARCHAR(255) NOT NULL,
  `fecha` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `importe` DECIMAL(10,2) NOT NULL,
  `estado` VARCHAR(50) DEFAULT 'Pendiente'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 8. ENTREGAS
CREATE TABLE IF NOT EXISTS `entregas` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `pedido` VARCHAR(50) NOT NULL,
  `cliente` VARCHAR(255) NOT NULL,
  `modalidad` VARCHAR(100) DEFAULT 'Recolección',
  `fecha` DATE DEFAULT NULL,
  `direccion` TEXT,
  `estado` VARCHAR(50) DEFAULT 'Programada'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 9. INGREDIENTES
CREATE TABLE IF NOT EXISTS `ingredientes` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `codigo` VARCHAR(50) NOT NULL,
  `ingrediente` VARCHAR(255) NOT NULL,
  `categoria` VARCHAR(100) DEFAULT '',
  `unidad` VARCHAR(50) DEFAULT 'kg',
  `cantidad` DECIMAL(10,2) DEFAULT 0,
  `costo_unitario` DECIMAL(10,2) DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 10. STOCK
CREATE TABLE IF NOT EXISTS `stock` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `codigo` VARCHAR(50) NOT NULL,
  `ingrediente` VARCHAR(255) NOT NULL,
  `existencia` DECIMAL(10,2) DEFAULT 0,
  `minimo` DECIMAL(10,2) DEFAULT 0,
  `unidad` VARCHAR(50) DEFAULT 'kg',
  `estado` VARCHAR(50) DEFAULT 'Óptimo'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 11. PROVEEDORES
CREATE TABLE IF NOT EXISTS `proveedores` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `codigo` VARCHAR(50) NOT NULL,
  `proveedor` VARCHAR(255) NOT NULL,
  `contacto` VARCHAR(255) NOT NULL,
  `telefono` VARCHAR(50) DEFAULT '',
  `producto` VARCHAR(255) DEFAULT '',
  `estado` VARCHAR(50) DEFAULT 'Activo'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 12. VENDEDORES
CREATE TABLE IF NOT EXISTS `vendedores` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `codigo` VARCHAR(50) NOT NULL,
  `vendedor` VARCHAR(255) NOT NULL,
  `telefono` VARCHAR(50) DEFAULT '',
  `correo` VARCHAR(255) DEFAULT '',
  `zona` VARCHAR(100) DEFAULT '',
  `comision` DECIMAL(5,2) DEFAULT 0,
  `estado` VARCHAR(50) DEFAULT 'Activo'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 13. MAYOREO
CREATE TABLE IF NOT EXISTS `mayoreo` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `codigo` VARCHAR(50) NOT NULL,
  `tipo_cliente` VARCHAR(100) NOT NULL,
  `compra_minima` DECIMAL(10,2) DEFAULT 0,
  `descuento` DECIMAL(5,2) DEFAULT 0,
  `vigencia` DATE DEFAULT NULL,
  `estado` VARCHAR(50) DEFAULT 'Activo'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ==============================================================
-- DATOS INICIALES (SEMILLA)
-- ==============================================================

-- Usuarios de prueba
INSERT IGNORE INTO `usuarios` (`id`, `nombre`, `correo`, `password`, `telefono`, `rol`) VALUES
(1, 'Administrador Demo', 'admin@creme.mx', 'admin123', '4771234567', 'admin'),
(2, 'Sofía Mendoza', 'sofia.mendoza@correo.com', '123456', '4778901234', 'cliente');

-- Productos iniciales
INSERT IGNORE INTO `productos` (`id`, `slug`, `codigo`, `nombre`, `descripcion`, `precio`, `imagen`, `notas`, `activo`) VALUES
(1, 'pastel-de-chocolate-belga-1', 'PAS-001', 'Pastel de Chocolate Belga', 'Bizcocho húmedo de cacao 70%, ganache de chocolate belga y avellanas tostadas.', 780.00, 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=800&q=80', 'Elaborado artesanalmente al momento.', 1),
(2, 'tarta-de-frutos-rojos-2', 'PAS-002', 'Tarta de Frutos Rojos', 'Masa sableé crujiente rellena de crema diplomática y frutos rojos frescos de temporada.', 720.00, 'https://images.unsplash.com/photo-1565958011703-44f9829ba187?auto=format&fit=crop&w=800&q=80', 'Elaborado artesanalmente al momento.', 1),
(3, 'opera-parisina-3', 'PAS-003', 'Ópera Parisina', 'Clásico francés con bizcocho Joconde, jarabe de café espresso y crema de mantequilla.', 820.00, 'https://images.unsplash.com/photo-1535141192574-5d4897c12636?auto=format&fit=crop&w=800&q=80', 'Elaborado artesanalmente al momento.', 1),
(4, 'red-velvet-artesanal-4', 'PAS-004', 'Red Velvet Artesanal', 'Suave terciopelo rojo con cacao suave, relleno y cubierto de crema de queso mascarpone.', 690.00, 'https://images.unsplash.com/photo-1586788680434-30d324b2d46f?auto=format&fit=crop&w=800&q=80', 'Elaborado artesanalmente al momento.', 1),
(5, 'tarta-de-limon-y-merengue-5', 'PAS-005', 'Tarta de Limón y Merengue', 'Curd de limón amarillo fresco sobre base crocante, coronado con merengue suizo flameado.', 650.00, 'https://images.unsplash.com/photo-1519869325930-281384150729?auto=format&fit=crop&w=800&q=80', 'Elaborado artesanalmente al momento.', 1);

-- Clientes iniciales
INSERT IGNORE INTO `clientes` (`id`, `codigo`, `nombre`, `telefono`, `correo`, `ultimo_pedido`, `estado`) VALUES
(1, 'CL-001', 'Sofía Mendoza', '4778901234', 'sofia.mendoza@correo.com', NOW(), 'Activo');
