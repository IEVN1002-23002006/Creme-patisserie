import json
import os
import re
from decimal import Decimal, InvalidOperation
from functools import wraps

from flask import Flask, request, jsonify
from flask_cors import CORS
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired
from werkzeug.security import generate_password_hash, check_password_hash
import mysql.connector

app = Flask(__name__)
CORS(app)

app.config['SECRET_KEY'] = os.environ.get(
    'SECRET_KEY',
    'creme-patisserie-leon-2026-clave-secreta'
)
serializer = URLSafeTimedSerializer(app.config['SECRET_KEY'])
TOKEN_MAX_AGE = 60 * 60 * 12  # 12 horas

DB_CONFIG = {
    'host': '127.0.0.1',
    'user': 'root',
    'password': '',
    'database': 'creme_patisserie',
    'port': 3306
}


def get_db():
    return mysql.connector.connect(**DB_CONFIG)


def crear_slug(texto: str) -> str:
    slug = re.sub(r'[^a-z0-9]+', '-', texto.lower().strip()).strip('-')
    return slug or 'pastel'


def generar_token(user: dict) -> str:
    return serializer.dumps({
        'id': user['id'],
        'correo': user['correo'],
        'rol': user['rol']
    })


def verificar_password(stored_password: str, plain_password: str) -> bool:
    if not stored_password:
        return False
    if stored_password.startswith(('pbkdf2:', 'scrypt:')):
        return check_password_hash(stored_password, plain_password)
    return stored_password == plain_password


def requiere_auth(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get('Authorization', '')
        if not auth_header.startswith('Bearer '):
            return jsonify({'error': 'Token de autenticación requerido'}), 401

        token = auth_header.split(' ', 1)[1].strip()
        try:
            datos_token = serializer.loads(token, max_age=TOKEN_MAX_AGE)
            request.usuario_actual = datos_token
        except SignatureExpired:
            return jsonify({'error': 'Tu sesión expiró. Inicia sesión nuevamente.'}), 401
        except BadSignature:
            return jsonify({'error': 'Token inválido'}), 401

        return f(*args, **kwargs)
    return decorated


def requiere_admin(f):
    @wraps(f)
    @requiere_auth
    def decorated(*args, **kwargs):
        if str(request.usuario_actual.get('rol', '')).lower() != 'admin':
            return jsonify({'error': 'Acceso denegado: se requieren permisos de administrador'}), 403
        return f(*args, **kwargs)
    return decorated


# ==========================================
# PRODUCTOS
# ==========================================

@app.get('/api/productos')
def listar_productos():

    conn = None
    cursor = None

    try:
        conn = get_db()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("""
            SELECT p.*
            FROM productos p
            WHERE p.activo = 1
            AND EXISTS (
                SELECT 1
                FROM recetas r
                WHERE r.producto_id = p.id
            )
            ORDER BY p.id ASC
        """)

        rows = cursor.fetchall()

        for r in rows:
            r['precio'] = float(r['precio'])
            r['id_num'] = r['id']
            r['id'] = r['slug']

        return jsonify(rows), 200

    except Exception as e:

        print('Error al consultar productos:', e)

        return jsonify({
            'error': 'No se pudieron consultar los productos'
        }), 500

    finally:

        if cursor:
            cursor.close()

        if conn and conn.is_connected():
            conn.close()

@app.get('/api/admin/productos')
@requiere_admin
def listar_productos_admin():

    conn = None
    cursor = None

    try:
        conn = get_db()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("""
            SELECT
                p.*,
                (
                    SELECT COUNT(*)
                    FROM recetas r
                    WHERE r.producto_id = p.id
                ) AS total_ingredientes
            FROM productos p
            ORDER BY p.id ASC
        """)

        rows = cursor.fetchall()

        for r in rows:
            r['precio'] = float(r['precio'])
            r['id_num'] = r['id']
            r['id'] = r['slug']

            r['tiene_receta'] = (
                r['total_ingredientes'] > 0
            )

        return jsonify(rows), 200

    except Exception as e:

        print('Error al consultar productos:', e)

        return jsonify({
            'error': 'No se pudieron consultar los productos'
        }), 500

    finally:

        if cursor:
            cursor.close()

        if conn and conn.is_connected():
            conn.close()


@app.post('/api/productos')
@requiere_admin
def crear_producto():

    data = request.get_json() or {}

    nombre = data.get('nombre', '').strip()
    descripcion = data.get('descripcion', '').strip()
    imagen = data.get('imagen', '').strip() or 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=800&q=80'
    notas = data.get('notas', 'Elaborado artesanalmente al momento.').strip()

    if not nombre:
        return jsonify({
            'error': 'Ingresa el nombre del pastel'
        }), 400

    try:
        precio = Decimal(str(data.get('precio', 0)))

        if not precio.is_finite() or precio <= 0:
            raise ValueError()

    except Exception:
        return jsonify({
            'error': 'Ingresa un precio válido'
        }), 400

    conn = None
    cursor = None

    try:
        conn = get_db()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("""
            SELECT COALESCE(MAX(id), 0) AS total
            FROM productos
        """)

        siguiente = cursor.fetchone()['total'] + 1

        codigo = f"PAS-{siguiente:03d}"
        slug = f"{crear_slug(nombre)}-{siguiente}"

        cursor.execute("""
            INSERT INTO productos (
                slug,
                codigo,
                nombre,
                descripcion,
                precio,
                imagen,
                notas,
                activo
            )
            VALUES (%s, %s, %s, %s, %s, %s, %s, 0)
        """, (
            slug,
            codigo,
            nombre,
            descripcion,
            precio,
            imagen,
            notas
        ))

        nuevo_id = cursor.lastrowid

        conn.commit()

        return jsonify({
            'id': slug,
            'id_num': nuevo_id,
            'codigo': codigo,
            'nombre': nombre,
            'descripcion': descripcion,
            'precio': float(precio),
            'imagen': imagen,
            'notas': notas,
            'activo': 0,
            'tiene_receta': False,
            'mensaje': 'Producto registrado. Agrega su receta antes de activarlo.'
        }), 201

    except Exception as e:

        if conn and conn.is_connected():
            conn.rollback()

        print('Error al crear producto:', e)

        return jsonify({
            'error': 'No se pudo registrar el producto'
        }), 500

    finally:

        if cursor:
            cursor.close()

        if conn and conn.is_connected():
            conn.close()


@app.put('/api/productos/<int:id_num>')
@requiere_admin
def actualizar_producto(id_num):

    data = request.get_json() or {}

    nombre = data.get('nombre', '').strip()
    descripcion = data.get('descripcion', '').strip()
    imagen = data.get('imagen', '').strip()

    if not nombre:
        return jsonify({
            'error': 'Ingresa el nombre del pastel'
        }), 400

    try:
        precio = Decimal(str(data.get('precio', 0)))

        if not precio.is_finite() or precio <= 0:
            raise ValueError()

    except Exception:
        return jsonify({
            'error': 'Ingresa un precio válido'
        }), 400

    conn = None
    cursor = None

    try:
        conn = get_db()
        conn.start_transaction()
        cursor = conn.cursor(dictionary=True)

        # CONSULTAR PRODUCTO

        cursor.execute("""
            SELECT id, activo, notas
            FROM productos
            WHERE id = %s
            FOR UPDATE
        """, (id_num,))

        producto = cursor.fetchone()

        if not producto:
            return jsonify({
                'error': 'Producto no encontrado'
            }), 404

        # VALIDAR ESTADO

        activo = data.get('activo', producto['activo'])

        if activo not in (0, 1, True, False):
            return jsonify({
                'error': 'Estado del producto no válido'
            }), 400

        activo = int(activo)

        # COMPROBAR RECETA

        cursor.execute("""
            SELECT COUNT(*) AS total
            FROM recetas
            WHERE producto_id = %s
        """, (id_num,))

        tiene_receta = cursor.fetchone()['total'] > 0

        # IMPEDIR ACTIVACIÓN SIN RECETA

        if activo == 1 and not tiene_receta:
            return jsonify({
                'error': 'Debes registrar la receta del pastel antes de activarlo'
            }), 409

        notas = data.get('notas', producto['notas'] or '')

        # ACTUALIZAR PRODUCTO

        cursor.execute("""
            UPDATE productos
            SET nombre = %s,
                descripcion = %s,
                precio = %s,
                imagen = %s,
                notas = %s,
                activo = %s
            WHERE id = %s
        """, (
            nombre,
            descripcion,
            precio,
            imagen,
            notas,
            activo,
            id_num
        ))

        conn.commit()

        return jsonify({
            'mensaje': 'Producto actualizado correctamente',
            'activo': activo,
            'tiene_receta': tiene_receta
        }), 200

    except Exception as e:

        if conn and conn.is_connected():
            conn.rollback()

        print('Error al actualizar producto:', e)

        return jsonify({
            'error': 'No se pudo actualizar el producto'
        }), 500

    finally:

        if conn and conn.is_connected():
            if conn.in_transaction:
                conn.rollback()

        if cursor:
            cursor.close()

        if conn and conn.is_connected():
            conn.close()

@app.delete('/api/productos/<int:id_num>')
@requiere_admin
def eliminar_producto(id_num):
    conn = None
    cursor = None
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("UPDATE productos SET activo = 0 WHERE id = %s", (id_num,))
        conn.commit()
        return jsonify({'mensaje': 'Producto eliminado'})
    except Exception as e:
        if conn and conn.is_connected():
            conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


# ==========================================
# PEDIDOS
# ==========================================

@app.get('/api/pedidos')
@requiere_auth
def listar_pedidos():
    cliente_filtro = request.args.get('cliente')
    telefono_filtro = request.args.get('telefono')

    conn = None
    cursor = None

    try:
        conn = get_db()
        cursor = conn.cursor(dictionary=True)

        consulta = """
            SELECT
                p.*,
                COALESCE(pg.monto_pagado, 0) AS monto_pagado,
                v.folio AS folio_venta,
                t.folio AS folio_ticket
            FROM pedidos p

            LEFT JOIN (
                SELECT pedido_id, SUM(monto) AS monto_pagado
                FROM pagos
                GROUP BY pedido_id
            ) pg ON pg.pedido_id = p.id

            LEFT JOIN ventas v
                ON v.pedido_id = p.id

            LEFT JOIN tickets t
                ON t.pedido_id = p.id
        """

        if cliente_filtro or telefono_filtro:
            consulta += """
                WHERE (%s IS NOT NULL AND p.cliente = %s)
                   OR (%s IS NOT NULL AND p.telefono = %s)
                ORDER BY p.id DESC
            """

            cursor.execute(
                consulta,
                (
                    cliente_filtro,
                    cliente_filtro,
                    telefono_filtro,
                    telefono_filtro
                )
            )

        else:
            consulta += " ORDER BY p.id DESC"
            cursor.execute(consulta)

        rows = cursor.fetchall()
        resultado = []

        for r in rows:

            total = Decimal(str(r['total'] or 0))

            monto_pagado = Decimal(
                str(r['monto_pagado'] or 0)
            )

            saldo_pendiente = max(
                total - monto_pagado,
                Decimal('0.00')
            )

            anticipo_requerido = (
                total * Decimal('0.50')
            ).quantize(Decimal('0.01'))

            # ESTADO DEL PAGO

            if r['folio_ticket'] is None:
                estado_pago = 'Por revisar'

            elif saldo_pendiente == Decimal('0.00'):
                estado_pago = 'Liquidado'

            elif monto_pagado >= anticipo_requerido:
                estado_pago = 'Anticipo 50%'

            elif monto_pagado > Decimal('0.00'):
                estado_pago = 'Pago parcial'

            else:
                estado_pago = 'Pendiente'

            resultado.append({
                'id': r['id'],
                'cliente': r['cliente'],
                'telefono': r['telefono'],
                'pastel': r['pastel'],
                'fechaEntrega': str(r['fecha_entrega']),
                'horarioEntrega': r['horario_entrega'],
                'modalidad': r['modalidad'],
                'direccion': r['direccion'],
                'dedicatoria': r['dedicatoria'],
                'metodoPago': r['metodo_pago'],

                # DESGLOSE DEL PEDIDO

                'subtotal': (
                    float(r['subtotal'])
                    if r['subtotal'] is not None else None
                ),

                'porcentajeDescuento': (
                    float(r['porcentaje_descuento'])
                    if r['porcentaje_descuento'] is not None else None
                ),

                'descuento': (
                    float(r['descuento'])
                    if r['descuento'] is not None else None
                ),

                'costoEnvio': (
                    float(r['costo_envio'])
                    if r['costo_envio'] is not None else None
                ),

                'total': float(total),

                # INFORMACIÓN DE PAGOS

                'anticipoRequerido': float(anticipo_requerido),

                'montoPagado': (
                    float(monto_pagado)
                    if r['folio_ticket'] is not None else None
                ),

                'saldoPendiente': (
                    float(saldo_pendiente)
                    if r['folio_ticket'] is not None else None
                ),

                'estadoPago': estado_pago,

                # FOLIOS

                'folioVenta': r['folio_venta'],
                'folioTicket': r['folio_ticket'],

                # CONTROL DE PAGOS

                'puedeRegistrarPago': (
                    r['folio_ticket'] is not None
                    and saldo_pendiente > Decimal('0.00')
                    and r['estado'] != 'Cancelado'
                ),

                'estado': r['estado']
            })

        return jsonify(resultado)

    except Exception as e:
        return jsonify({
            'error': 'No se pudieron consultar los pedidos',
            'detalle': str(e)
        }), 500

    finally:
        if cursor:
            cursor.close()

        if conn and conn.is_connected():
            conn.close()


@app.post('/api/pedidos')
@requiere_auth
def crear_pedido():
    data = request.get_json() or {}

    cliente = data.get('cliente', '').strip() or 'Cliente General'
    telefono = data.get('telefono', '').strip()
    correo = data.get('correo', '').strip()
    fecha_entrega = data.get('fechaEntrega')
    horario_entrega = data.get('horarioEntrega', '14:00 - 16:00')
    modalidad_raw = str(data.get('modalidad', 'Recolección')).strip().lower()
    modalidad = 'Domicilio' if 'domicilio' in modalidad_raw else 'Recolección'

    direccion = data.get('direccion', '').strip()
    if modalidad == 'Recolección' and not direccion:
        direccion = 'Sucursal León (Recolección en tienda)'

    dedicatoria = data.get('dedicatoria', '').strip()
    metodo_pago_raw = str(data.get('metodoPago', 'transferencia')).strip()
    metodo_pago = 'Tarjeta' if 'tarjeta' in metodo_pago_raw.lower() else 'Transferencia'

    items = data.get('items', [])
    if not isinstance(items, list) or not items:
        return jsonify({'error': 'Debes agregar al menos un pastel al pedido.'}), 400

    conn = None
    cursor = None

    try:
        conn = get_db()
        cursor = conn.cursor()

        items_validados = []
        subtotal_items = Decimal('0.00')

        for item in items:
            if not isinstance(item, dict):
                return jsonify({'error': 'Producto no válido.'}), 400

            try:
                producto_id = int(item.get('id_num'))
                cantidad_decimal = Decimal(str(item.get('cantidad', 1)))
                if (
                    not cantidad_decimal.is_finite()
                    or cantidad_decimal <= 0
                    or cantidad_decimal != cantidad_decimal.to_integral_value()
                ):
                    raise ValueError()
                cantidad = int(cantidad_decimal)
            except (TypeError, ValueError, ArithmeticError):
                return jsonify({'error': 'Producto o cantidad no válida.'}), 400

            cursor.execute(
                "SELECT id, nombre, precio FROM productos WHERE id = %s AND activo = 1",
                (producto_id,)
            )
            producto = cursor.fetchone()

            if producto is None:
                return jsonify({'error': 'Uno de los productos no está disponible en el catálogo.'}), 400

            precio = Decimal(str(producto[2]))
            subtotal = precio * cantidad

            items_validados.append({
                'id_num': producto[0],
                'nombre': producto[1],
                'cantidad': cantidad,
                'precio': precio
            })
            subtotal_items += subtotal

        items = items_validados
        resumen_pastel = ', '.join([f"{item['nombre']} (x{item['cantidad']})" for item in items])
        costo_envio = Decimal('80.00') if modalidad == 'Domicilio' else Decimal('0.00')

        # Calcular descuento por volumen
        cantidad_total = sum(item['cantidad'] for item in items)
        if cantidad_total >= 5:
            porcentaje_descuento = Decimal('0.10')
        elif cantidad_total >= 3:
            porcentaje_descuento = Decimal('0.05')
        else:
            porcentaje_descuento = Decimal('0.00')

        descuento = (subtotal_items * porcentaje_descuento).quantize(Decimal('0.01'))
        total = subtotal_items - descuento + costo_envio

        # Todos los pedidos comienzan sin pagos confirmados
        monto_pagado = Decimal('0.00')
        saldo_pendiente = total
        estado_pago = 'Pendiente'
        estado_ticket = 'Pendiente'

        # 1. TABLA PEDIDOS
        cursor.execute(
            """INSERT INTO pedidos
            (cliente, telefono, pastel, fecha_entrega,
            horario_entrega, modalidad, direccion,
            dedicatoria, metodo_pago, subtotal,
            porcentaje_descuento, descuento, costo_envio,
            total, estado)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s,
            %s, %s, %s, %s, %s, %s, %s)""",
            (
                cliente, telefono, resumen_pastel, fecha_entrega,
                horario_entrega, modalidad, direccion,
                dedicatoria, metodo_pago, subtotal_items,
                porcentaje_descuento * 100, descuento,
                costo_envio, total, 'Pendiente'
            )
        )

        pedido_id = cursor.lastrowid
        folio_pedido = f"PED-{pedido_id:03d}"

        # 2. TABLA PEDIDO_DETALLES
        for item in items:
            cant = int(item['cantidad'])
            precio_u = item['precio']
            cursor.execute(
                """INSERT INTO pedido_detalles
                (pedido_id, producto_id, nombre_pastel, cantidad, precio_unitario, subtotal)
                VALUES (%s, %s, %s, %s, %s, %s)""",
                (pedido_id, item['id_num'], item['nombre'], cant, precio_u, cant * precio_u)
            )

        # 3. TABLA CLIENTES
        cursor.execute(
            """SELECT id, codigo FROM clientes
            WHERE (%s != '' AND correo = %s)
               OR (%s != '' AND telefono = %s)
               OR (%s != '' AND nombre = %s)
            LIMIT 1""",
            (correo, correo, telefono, telefono, cliente, cliente)
        )
        cliente_existente = cursor.fetchone()

        if cliente_existente:
            cliente_id_db = cliente_existente[0]
            codigo_cliente = cliente_existente[1]
            cursor.execute(
                """UPDATE clientes SET
                ultimo_pedido = NOW(),
                telefono = CASE WHEN %s != '' THEN %s ELSE telefono END,
                correo = CASE WHEN %s != '' THEN %s ELSE correo END,
                nombre = CASE WHEN %s != '' THEN %s ELSE nombre END,
                estado = 'Activo'
                WHERE id = %s""",
                (telefono, telefono, correo, correo, cliente, cliente, cliente_id_db)
            )
        else:
            cursor.execute("SELECT COALESCE(MAX(id), 0) FROM clientes")
            ultimo_id = cursor.fetchone()[0]
            codigo_cliente = f"CL-{ultimo_id + 1:03d}"
            cursor.execute(
                """INSERT INTO clientes
                (codigo, nombre, telefono, correo, ultimo_pedido, estado)
                VALUES (%s, %s, %s, %s, NOW(), 'Activo')""",
                (codigo_cliente, cliente, telefono, correo)
            )

        # 4. VENTA PENDIENTE DE LIQUIDACIÓN
        folio_venta = None

       # 5. TABLA TICKETS
        folio_ticket = f"TCK-PED-{pedido_id:03d}"

        cursor.execute(
            """INSERT INTO tickets
            (folio, venta, cliente, fecha, importe, estado, pedido_id)
            VALUES (%s, %s, %s, NOW(), %s, %s, %s)""",
            (
                folio_ticket,
                'Pendiente',
                cliente,
                total,
                'Pendiente',
                pedido_id
            )
        )

        # 6. TABLA ENTREGAS
        cursor.execute(
            """INSERT INTO entregas
            (pedido, cliente, modalidad, fecha, direccion, estado)
            VALUES (%s, %s, %s, %s, %s, %s)""",
            (folio_pedido, cliente, modalidad, fecha_entrega, direccion, 'Programada')
        )

        conn.commit()

        return jsonify({
            'id': pedido_id,
            'folioPedido': folio_pedido,
            'folioVenta': folio_venta,
            'folioTicket': folio_ticket,
            'codigoCliente': codigo_cliente,
            'cliente': cliente,
            'correo': correo,
            'telefono': telefono,
            'pastel': resumen_pastel,
            'fechaEntrega': str(fecha_entrega),
            'horarioEntrega': horario_entrega,
            'modalidad': modalidad,
            'direccion': direccion,
            'metodoPago': metodo_pago,
            'cantidadTotal': cantidad_total,
            'subtotal': float(subtotal_items),
            'porcentajeDescuento': float(porcentaje_descuento * 100),
            'descuento': float(descuento),
            'costoEnvio': float(costo_envio),
            'total': float(total),
            'anticipoRequerido': float((total * Decimal('0.50')).quantize(Decimal('0.01'))),
            'montoPagado': float(monto_pagado),
            'saldoPendiente': float(saldo_pendiente),
            'estadoPago': estado_pago,
            'estado': 'Pendiente',
            'mensaje': 'Compra registrada exitosamente'
        }), 201

    except Exception as e:
        if conn and conn.is_connected():
            conn.rollback()
        return jsonify({
            'error': 'Error al registrar la compra en las tablas del sistema',
            'detalle': str(e)
        }), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@app.post('/api/pedidos/<int:pedido_id>/pagos')
@requiere_admin
def registrar_pago_pedido(pedido_id):
    data = request.get_json() or {}

    tipo = str(data.get('tipo', '')).strip().lower()
    metodo_pago = str(data.get('metodoPago') or '').strip()

    if tipo not in ['anticipo', 'liquidacion']:
        return jsonify({'error': 'Tipo de pago no válido'}), 400

    conn = None
    cursor = None

    try:
        conn = get_db()
        conn.start_transaction()
        cursor = conn.cursor(dictionary=True)

        # 1. CONSULTAR Y BLOQUEAR EL PEDIDO

        cursor.execute(
            """SELECT id, cliente, pastel, total,
                      metodo_pago, estado
               FROM pedidos
               WHERE id = %s
               FOR UPDATE""",
            (pedido_id,)
        )

        pedido = cursor.fetchone()

        if not pedido:
            return jsonify({'error': 'Pedido no encontrado'}), 404

        if pedido['estado'] == 'Cancelado':
            return jsonify({
                'error': 'No puedes registrar pagos de un pedido cancelado'
            }), 400

        total = Decimal(str(pedido['total']))

        metodo_pago = metodo_pago or pedido['metodo_pago']

        if not metodo_pago:
            return jsonify({
                'error': 'Selecciona un método de pago'
            }), 400

        # 2. COMPROBAR QUE EL TICKET ESTÉ VINCULADO

        cursor.execute(
            """SELECT id, folio
               FROM tickets
               WHERE pedido_id = %s
               FOR UPDATE""",
            (pedido_id,)
        )

        ticket = cursor.fetchone()

        if not ticket:
            return jsonify({
                'error': 'Este pedido es anterior al nuevo sistema de pagos y requiere revisión'
            }), 409

        # 3. CONSULTAR PAGOS ANTERIORES

        cursor.execute(
            """SELECT COALESCE(SUM(monto), 0) AS pagado
               FROM pagos
               WHERE pedido_id = %s""",
            (pedido_id,)
        )

        pagado_actual = Decimal(
            str(cursor.fetchone()['pagado'])
        )

        saldo_actual = total - pagado_actual

        if saldo_actual <= Decimal('0.00'):
            return jsonify({
                'error': 'Este pedido ya está liquidado'
            }), 409

        # 4. CALCULAR EL IMPORTE DEL PAGO

        anticipo_requerido = (
            total * Decimal('0.50')
        ).quantize(Decimal('0.01'))

        if tipo == 'anticipo':

            if pagado_actual > Decimal('0.00'):
                return jsonify({
                    'error': 'El anticipo ya fue registrado'
                }), 409

            monto_abono = anticipo_requerido
            tipo_registro = 'Anticipo'

        else:

            monto_abono = saldo_actual

            tipo_registro = (
                'Pago completo'
                if pagado_actual == Decimal('0.00')
                else 'Liquidacion'
            )

        if monto_abono <= 0 or monto_abono > saldo_actual:
            return jsonify({
                'error': 'El importe del pago no es válido'
            }), 400

        # 5. REGISTRAR EL PAGO

        cursor.execute(
            """INSERT INTO pagos
               (pedido_id, tipo, monto, metodo_pago)
               VALUES (%s, %s, %s, %s)""",
            (
                pedido_id,
                tipo_registro,
                monto_abono,
                metodo_pago
            )
        )

        nuevo_pagado = pagado_actual + monto_abono
        nuevo_saldo = total - nuevo_pagado

        folio_venta = None

        # 6. GENERAR VENTA ÚNICAMENTE AL LIQUIDAR

        if nuevo_saldo == Decimal('0.00'):

            nuevo_estado_pago = 'Liquidado'
            nuevo_estado_ticket = 'Pagado'

            folio_venta = f"VEN-PED-{pedido_id:03d}"

            cursor.execute(
                """SELECT DISTINCT metodo_pago
                   FROM pagos
                   WHERE pedido_id = %s""",
                (pedido_id,)
            )

            metodos = cursor.fetchall()

            metodo_venta = (
                metodos[0]['metodo_pago']
                if len(metodos) == 1
                else 'Mixto'
            )

            cursor.execute(
                """INSERT INTO ventas
                   (folio, cliente, producto, fecha,
                    total, metodo_pago, pedido_id)
                   VALUES (%s, %s, %s, NOW(), %s, %s, %s)""",
                (
                    folio_venta,
                    pedido['cliente'],
                    pedido['pastel'][:150],
                    total,
                    metodo_venta,
                    pedido_id
                )
            )

            # ACTUALIZAR TICKET CON LA VENTA

            cursor.execute(
                """UPDATE tickets
                   SET estado = %s, venta = %s
                   WHERE pedido_id = %s""",
                (
                    nuevo_estado_ticket,
                    folio_venta,
                    pedido_id
                )
            )

        else:

            nuevo_estado_pago = 'Anticipo 50%'
            nuevo_estado_ticket = 'Anticipo 50%'

            cursor.execute(
                """UPDATE tickets
                   SET estado = %s
                   WHERE pedido_id = %s""",
                (
                    nuevo_estado_ticket,
                    pedido_id
                )
            )

        conn.commit()

        # 7. DEVOLVER INFORMACIÓN ACTUALIZADA

        return jsonify({
            'mensaje': 'Pago registrado correctamente',
            'pedidoId': pedido_id,
            'montoAbonado': float(monto_abono),
            'anticipoRequerido': float(anticipo_requerido),
            'montoPagado': float(nuevo_pagado),
            'saldoPendiente': float(nuevo_saldo),
            'estadoPago': nuevo_estado_pago,
            'estadoTicket': nuevo_estado_ticket,
            'folioVenta': folio_venta,
            'ventaRegistrada': folio_venta is not None
        }), 200

    except Exception as e:

        if conn and conn.is_connected():
            conn.rollback()

        return jsonify({
            'error': 'Error al registrar el pago',
            'detalle': str(e)
        }), 500

    finally:

        if conn and conn.is_connected():
            if conn.in_transaction:
                conn.rollback()

        if cursor:
            cursor.close()

        if conn and conn.is_connected():
            conn.close()


@app.patch('/api/pedidos/<int:pedido_id>/estado')
@requiere_admin
def cambiar_estado_pedido(pedido_id):
    data = request.get_json() or {}
    nuevo_estado = data.get('estado')

    estados_validos = [
        'Pendiente',
        'En preparación',
        'Entregado'
    ]

    if nuevo_estado not in estados_validos:
        return jsonify({'error': 'Estado no válido'}), 400

    conn = None
    cursor = None

    try:
        conn = get_db()
        conn.start_transaction()
        cursor = conn.cursor(dictionary=True)

        # 1. CONSULTAR PEDIDO

        cursor.execute(
            """SELECT id, estado, total
               FROM pedidos
               WHERE id = %s
               FOR UPDATE""",
            (pedido_id,)
        )

        pedido = cursor.fetchone()

        if pedido is None:
            return jsonify({'error': 'Pedido no encontrado'}), 404

        estado_actual = pedido['estado']

        if estado_actual == nuevo_estado:
            return jsonify({
                'mensaje': 'El pedido ya tiene este estado',
                'estado': nuevo_estado
            })

        # 2. VALIDAR TRANSICIONES

        transiciones = {
            'Pendiente': ['En preparación'],
            'En preparación': ['Entregado'],
            'Entregado': []
        }

        if nuevo_estado not in transiciones.get(estado_actual, []):
            return jsonify({
                'error': 'No se permite este cambio de estado'
            }), 400

        # 3. VERIFICAR PEDIDOS ANTIGUOS

        cursor.execute(
            """SELECT id FROM tickets
               WHERE pedido_id = %s
               FOR UPDATE""",
            (pedido_id,)
        )

        if not cursor.fetchone():
            return jsonify({
                'error': 'Este pedido pertenece al sistema anterior y requiere una revisión de sus pagos.'
            }), 409

        # 4. CONSULTAR PAGOS REGISTRADOS

        cursor.execute(
            """SELECT COALESCE(SUM(monto), 0) AS pagado
               FROM pagos
               WHERE pedido_id = %s""",
            (pedido_id,)
        )

        monto_pagado = Decimal(
            str(cursor.fetchone()['pagado'])
        )

        total = Decimal(str(pedido['total']))

        anticipo_requerido = (
            total * Decimal('0.50')
        ).quantize(Decimal('0.01'))

        saldo_pendiente = total - monto_pagado

        # 5. VALIDAR ANTICIPO

        if nuevo_estado == 'En preparación':

            if monto_pagado < anticipo_requerido:
                return jsonify({
                    'error': 'Se requiere registrar al menos el anticipo del 50% antes de iniciar la preparación.',
                    'anticipoRequerido': float(anticipo_requerido),
                    'montoPagado': float(monto_pagado),
                    'faltanteAnticipo': float(
                        anticipo_requerido - monto_pagado
                    )
                }), 400

        # 6. VALIDAR LIQUIDACIÓN

        if nuevo_estado == 'Entregado':

            if saldo_pendiente > Decimal('0.00'):
                return jsonify({
                    'error': 'El pedido tiene saldo pendiente. Registra la liquidación antes de marcarlo como Entregado.',
                    'saldoPendiente': float(saldo_pendiente)
                }), 400

            cursor.execute(
                """SELECT id FROM ventas
                   WHERE pedido_id = %s""",
                (pedido_id,)
            )

            if not cursor.fetchone():
                return jsonify({
                    'error': 'No existe una venta vinculada a este pedido. Revisa sus pagos.'
                }), 409

        # 7. DESCONTAR INGREDIENTES

        if nuevo_estado == 'En preparación':

            cursor.execute(
                """SELECT COUNT(*) AS total
                   FROM movimientos_stock
                   WHERE pedido_id = %s
                   AND tipo = 'Salida'""",
                (pedido_id,)
            )

            if cursor.fetchone()['total'] > 0:
                return jsonify({
                    'error': 'Este pedido ya tiene ingredientes descontados'
                }), 409

            # VALIDAR RECETAS Y CANTIDADES

            cursor.execute(
                """SELECT pd.producto_id
                   FROM pedido_detalles pd
                   WHERE pd.pedido_id = %s
                   AND (
                       pd.producto_id IS NULL
                       OR pd.cantidad IS NULL
                       OR pd.cantidad <= 0
                       OR NOT EXISTS (
                           SELECT 1
                           FROM recetas r
                           WHERE r.producto_id = pd.producto_id
                       )
                   )""",
                (pedido_id,)
            )

            if cursor.fetchall():
                return jsonify({
                    'error': 'El pedido contiene productos sin receta o cantidades no válidas'
                }), 400

            # CALCULAR INGREDIENTES REQUERIDOS

            cursor.execute(
                """SELECT
                       r.ingrediente_id,
                       SUM(r.cantidad * pd.cantidad) AS requerido
                   FROM pedido_detalles pd
                   INNER JOIN recetas r
                       ON r.producto_id = pd.producto_id
                   WHERE pd.pedido_id = %s
                   GROUP BY r.ingrediente_id
                   ORDER BY r.ingrediente_id""",
                (pedido_id,)
            )

            ingredientes = cursor.fetchall()

            if not ingredientes:
                return jsonify({
                    'error': 'El pedido no tiene ingredientes asociados'
                }), 400

            faltantes = []
            descuentos = []

            # 8. COMPROBAR EXISTENCIAS

            for item in ingredientes:

                ingrediente_id = item['ingrediente_id']

                requerido = Decimal(
                    str(item['requerido'])
                )

                cursor.execute(
                    """SELECT id, ingrediente, unidad
                       FROM ingredientes
                       WHERE id = %s
                       FOR UPDATE""",
                    (ingrediente_id,)
                )

                ingrediente = cursor.fetchone()

                if not ingrediente:
                    return jsonify({
                        'error': 'No se encontró un ingrediente de la receta'
                    }), 409

                cursor.execute(
                    """SELECT id, existencia
                       FROM stock
                       WHERE ingrediente_id = %s
                       FOR UPDATE""",
                    (ingrediente_id,)
                )

                stock = cursor.fetchone()

                disponible = (
                    Decimal(str(stock['existencia']))
                    if stock else Decimal('0.00')
                )

                if disponible < requerido:

                    faltantes.append({
                        'ingrediente': ingrediente['ingrediente'],
                        'unidad': ingrediente['unidad'],
                        'requerido': float(requerido),
                        'disponible': float(disponible),
                        'faltante': float(requerido - disponible)
                    })

                else:

                    descuentos.append({
                        'ingrediente_id': ingrediente_id,
                        'requerido': requerido,
                        'anterior': disponible,
                        'nueva': disponible - requerido
                    })

            # 9. GENERAR ALERTAS DE INVENTARIO

            if faltantes:
                conn.rollback()

                return jsonify({
                    'error': 'No hay suficientes ingredientes para preparar este pedido.',
                    'faltantes': faltantes
                }), 409

            # 10. ACTUALIZAR INVENTARIO

            for item in descuentos:

                cursor.execute(
                    """UPDATE stock
                       SET existencia = %s
                       WHERE ingrediente_id = %s""",
                    (
                        item['nueva'],
                        item['ingrediente_id']
                    )
                )

                cursor.execute(
                    """UPDATE ingredientes
                       SET cantidad = %s
                       WHERE id = %s""",
                    (
                        item['nueva'],
                        item['ingrediente_id']
                    )
                )

                cursor.execute(
                    """INSERT INTO movimientos_stock (
                        ingrediente_id,
                        pedido_id,
                        tipo,
                        cantidad,
                        existencia_anterior,
                        existencia_nueva,
                        motivo
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s)""",
                    (
                        item['ingrediente_id'],
                        pedido_id,
                        'Salida',
                        item['requerido'],
                        item['anterior'],
                        item['nueva'],
                        f'Preparación del pedido #{pedido_id}'
                    )
                )

        # 11. ACTUALIZAR ESTADO DEL PEDIDO

        cursor.execute(
            """UPDATE pedidos
               SET estado = %s
               WHERE id = %s""",
            (nuevo_estado, pedido_id)
        )

        conn.commit()

        return jsonify({
            'mensaje': 'Estado actualizado correctamente',
            'estado': nuevo_estado
        })

    except Exception as e:

        if conn and conn.is_connected():
            conn.rollback()

        return jsonify({
            'error': 'Error al actualizar el estado del pedido',
            'detalle': str(e)
        }), 500

    finally:

        if conn and conn.is_connected():
            if conn.in_transaction:
                conn.rollback()

        if cursor:
            cursor.close()

        if conn and conn.is_connected():
            conn.close()

# ==========================================
# AUTENTICACIÓN
# ==========================================

@app.post('/api/auth/login')
def login():
    data = request.get_json() or {}
    correo = data.get('correo', '').strip()
    password = data.get('password', '').strip()

    conn = None
    cursor = None
    try:
        conn = get_db()
        cursor = conn.cursor(dictionary=True)

        cursor.execute(
            """SELECT id, nombre, correo, password, telefono, rol
            FROM usuarios
            WHERE correo = %s""",
            (correo,)
        )

        user = cursor.fetchone()

        if not user or not verificar_password(user['password'], password):
            return jsonify({'error': 'Credenciales incorrectas'}), 401

        # Migrar contraseña en texto plano a hash seguro automáticamente
        if not user['password'].startswith(('pbkdf2:', 'scrypt:')):
            nuevo_hash = generate_password_hash(password)
            cursor.execute("UPDATE usuarios SET password = %s WHERE id = %s", (nuevo_hash, user['id']))
            conn.commit()

        user.pop('password', None)
        user['token'] = generar_token(user)

        return jsonify(user)
    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@app.post('/api/auth/registro')
def registro():
    data = request.get_json() or {}
    nombre = data.get('nombre', 'Cliente Crème').strip()
    correo = data.get('correo', '').strip()
    password = data.get('password', '').strip()
    telefono = data.get('telefono', '').strip()

    if not correo or not password:
        return jsonify({'error': 'El correo y la contraseña son obligatorios'}), 400

    password_hash = generate_password_hash(password)
    conn = None
    cursor = None

    try:
        conn = get_db()
        cursor = conn.cursor()

        cursor.execute(
            """INSERT INTO usuarios
            (nombre, correo, password, telefono, rol)
            VALUES (%s, %s, %s, %s, 'cliente')""",
            (nombre, correo, password_hash, telefono)
        )

        conn.commit()
        user_id = cursor.lastrowid

        cursor.execute("SELECT id FROM clientes WHERE correo = %s LIMIT 1", (correo,))
        if not cursor.fetchone():
            cursor.execute("SELECT COALESCE(MAX(id), 0) FROM clientes")
            ultimo_c = cursor.fetchone()[0]
            cod = f"CL-{ultimo_c + 1:03d}"
            cursor.execute(
                """INSERT INTO clientes
                (codigo, nombre, telefono, correo, estado)
                VALUES (%s, %s, %s, %s, 'Activo')""",
                (cod, nombre, telefono, correo)
            )
            conn.commit()

        usuario_resp = {
            'id': user_id,
            'nombre': nombre,
            'correo': correo,
            'telefono': telefono,
            'rol': 'cliente'
        }
        usuario_resp['token'] = generar_token(usuario_resp)

        return jsonify(usuario_resp), 201

    except mysql.connector.IntegrityError:
        return jsonify({'error': 'El correo ya está registrado'}), 400
    except Exception as e:
        if conn and conn.is_connected():
            conn.rollback()
        return jsonify({'error': 'Error al registrar usuario', 'detalle': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


# ==========================================
# CLIENTES
# ==========================================

@app.get('/api/clientes')
@requiere_admin
def listar_clientes():
    conn = None
    cursor = None
    try:
        conn = get_db()
        cursor = conn.cursor(dictionary=True)
        cursor.execute("SELECT * FROM clientes ORDER BY id DESC")
        rows = cursor.fetchall()

        for r in rows:
            r['ultimo_pedido'] = str(r['ultimo_pedido']) if r['ultimo_pedido'] else ''

        return jsonify(rows)
    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@app.post('/api/clientes')
@requiere_admin
def crear_cliente():
    data = request.get_json() or {}
    conn = None
    cursor = None
    try:
        conn = get_db()
        cursor = conn.cursor()

        codigo = data.get('codigo', '').strip()
        if not codigo:
            cursor.execute("SELECT COALESCE(MAX(id), 0) FROM clientes")
            codigo = f"CL-{cursor.fetchone()[0] + 1:03d}"

        cursor.execute(
            """INSERT INTO clientes
            (codigo, nombre, telefono, correo, ultimo_pedido, estado)
            VALUES (%s, %s, %s, %s, %s, %s)""",
            (
                codigo,
                data.get('nombre', '').strip(),
                data.get('telefono', '').strip(),
                data.get('correo', '').strip(),
                data.get('ultimo_pedido') or None,
                data.get('estado', 'Activo')
            )
        )

        conn.commit()
        nuevo_id = cursor.lastrowid

        return jsonify({'id': nuevo_id, 'codigo': codigo}), 201
    except Exception as e:
        if conn and conn.is_connected():
            conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@app.put('/api/clientes/<int:cliente_id>')
@requiere_admin
def actualizar_cliente(cliente_id):
    data = request.get_json() or {}
    conn = None
    cursor = None
    try:
        conn = get_db()
        cursor = conn.cursor()

        cursor.execute(
            """UPDATE clientes SET
            codigo = %s,
            nombre = %s,
            telefono = %s,
            correo = %s,
            ultimo_pedido = %s,
            estado = %s
            WHERE id = %s""",
            (
                data.get('codigo', '').strip(),
                data.get('nombre', '').strip(),
                data.get('telefono', '').strip(),
                data.get('correo', '').strip(),
                data.get('ultimo_pedido') or None,
                data.get('estado', 'Activo'),
                cliente_id
            )
        )

        conn.commit()
        return jsonify({'mensaje': 'Cliente actualizado'})
    except Exception as e:
        if conn and conn.is_connected():
            conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@app.delete('/api/clientes/<int:cliente_id>')
@requiere_admin
def eliminar_cliente(cliente_id):
    conn = None
    cursor = None
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM clientes WHERE id = %s", (cliente_id,))
        conn.commit()
        return jsonify({'mensaje': 'Cliente eliminado'})
    except Exception as e:
        if conn and conn.is_connected():
            conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


# ==========================================
# INGREDIENTES
# ==========================================

@app.get('/api/ingredientes')
@requiere_admin
def listar_ingredientes():
    conn = None
    cursor = None
    try:
        conn = get_db()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("SELECT * FROM ingredientes ORDER BY id DESC")
        rows = cursor.fetchall()

        for r in rows:
            r['cantidad'] = float(r['cantidad'] or 0)
            r['costo_unitario'] = float(r['costo_unitario'] or 0)

        return jsonify(rows)
    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@app.post('/api/ingredientes')
@requiere_admin
def crear_ingrediente():
    data = request.get_json() or {}

    codigo = data.get('codigo', '').strip()
    ingrediente = data.get('ingrediente', '').strip()
    categoria = data.get('categoria', '').strip()
    unidad = data.get('unidad', '').strip() or 'kg'

    try:
        cantidad = float(data.get('cantidad') or 0)
        costo_unitario = float(data.get('costo_unitario') or 0)
    except (ValueError, TypeError):
        return jsonify({'error': 'Cantidad o costo inválido'}), 400

    if not codigo or not ingrediente:
        return jsonify({'error': 'Completa los campos obligatorios'}), 400

    if cantidad < 0 or costo_unitario < 0:
        return jsonify({'error': 'No se permiten valores negativos'}), 400

    conn = None
    cursor = None

    try:
        conn = get_db()
        cursor = conn.cursor()

        cursor.execute("SELECT codigo FROM ingredientes WHERE codigo = %s", (codigo,))
        if cursor.fetchone():
            return jsonify({'error': 'El ingrediente ya existe'}), 409

        cursor.execute("SELECT codigo FROM stock WHERE codigo = %s", (codigo,))
        if cursor.fetchone():
            return jsonify({'error': 'El código ya existe en stock'}), 409

        cursor.execute("""
            INSERT INTO ingredientes
            (codigo, ingrediente, categoria, unidad, cantidad, costo_unitario)
            VALUES (%s, %s, %s, %s, %s, %s)
        """, (codigo, ingrediente, categoria, unidad, cantidad, costo_unitario))

        nuevo_id = cursor.lastrowid

        cursor.execute("""
            INSERT INTO stock
            (ingrediente_id, codigo, ingrediente, existencia, minimo, unidad)
            VALUES (%s, %s, %s, %s, %s, %s)
        """, (nuevo_id, codigo, ingrediente, cantidad, 0, unidad))

        conn.commit()

        return jsonify({
            'id': nuevo_id,
            'mensaje': 'Ingrediente registrado en inventario'
        }), 201

    except Exception as error:
        if conn and conn.is_connected():
            conn.rollback()
        return jsonify({'error': str(error)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@app.put('/api/ingredientes/<int:ingrediente_id>')
@requiere_admin
def actualizar_ingrediente(ingrediente_id):
    data = request.get_json() or {}
    conn = None
    cursor = None

    try:
        conn = get_db()
        cursor = conn.cursor()

        codigo = data.get('codigo', '').strip()
        ingrediente = data.get('ingrediente', '').strip()
        categoria = data.get('categoria', '').strip()
        unidad = data.get('unidad', '').strip()
        cantidad = data.get('cantidad', 0)
        costo_unitario = data.get('costo_unitario', 0)

        cursor.execute("SELECT unidad FROM ingredientes WHERE id = %s FOR UPDATE", (ingrediente_id,))
        registro = cursor.fetchone()

        if registro is None:
            return jsonify({'error': 'Ingrediente no encontrado'}), 404

        if unidad != registro[0]:
            return jsonify({
                'error': 'No puedes cambiar la unidad sin convertir las cantidades de las recetas y del inventario.'
            }), 400

        cursor.execute("""
            UPDATE ingredientes SET
                codigo = %s,
                ingrediente = %s,
                categoria = %s,
                unidad = %s,
                cantidad = %s,
                costo_unitario = %s
            WHERE id = %s
        """, (codigo, ingrediente, categoria, unidad, cantidad, costo_unitario, ingrediente_id))

        cursor.execute("""
            UPDATE stock SET
                ingrediente = %s,
                existencia = %s,
                unidad = %s
            WHERE ingrediente_id = %s
        """, (ingrediente, cantidad, unidad, ingrediente_id))

        conn.commit()
        return jsonify({'mensaje': 'Ingrediente y stock actualizados correctamente'})

    except Exception as error:
        if conn and conn.is_connected():
            conn.rollback()
        return jsonify({'error': str(error)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@app.delete('/api/ingredientes/<int:ingrediente_id>')
@requiere_admin
def eliminar_ingrediente(ingrediente_id):
    conn = None
    cursor = None
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM ingredientes WHERE id = %s", (ingrediente_id,))
        conn.commit()
        return jsonify({'mensaje': 'Ingrediente eliminado'})
    except Exception as e:
        if conn and conn.is_connected():
            conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


# ==========================================
# TICKETS
# ==========================================

@app.get('/api/tickets')
@requiere_admin
def listar_tickets():
    conn = None
    cursor = None
    try:
        conn = get_db()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("""
            SELECT id, folio, venta, cliente,
            DATE_FORMAT(fecha, '%Y-%m-%d %H:%i:%s') AS fecha,
            importe, estado
            FROM tickets
            ORDER BY id DESC
        """)
        rows = cursor.fetchall()

        for r in rows:
            r['importe'] = float(r['importe'] or 0)

        return jsonify(rows)
    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@app.post('/api/tickets')
@requiere_admin
def crear_ticket():
    data = request.get_json() or {}
    conn = None
    cursor = None
    try:
        conn = get_db()
        cursor = conn.cursor()

        cursor.execute("""
            INSERT INTO tickets
            (folio, venta, cliente, fecha, importe, estado)
            VALUES (%s, %s, %s, COALESCE(%s, NOW()), %s, %s)
        """, (
            data.get('folio', '').strip(),
            data.get('venta', '').strip(),
            data.get('cliente', '').strip(),
            data.get('fecha') or None,
            float(data.get('importe') or 0),
            data.get('estado', 'Pendiente').strip()
        ))

        conn.commit()
        nuevo_id = cursor.lastrowid
        return jsonify({'id': nuevo_id, 'mensaje': 'Ticket registrado'}), 201
    except Exception as e:
        if conn and conn.is_connected():
            conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@app.put('/api/tickets/<int:ticket_id>')
@requiere_admin
def actualizar_ticket(ticket_id):
    data = request.get_json() or {}
    conn = None
    cursor = None
    try:
        conn = get_db()
        cursor = conn.cursor()

        cursor.execute("""
            UPDATE tickets SET
            folio = %s,
            venta = %s,
            cliente = %s,
            fecha = COALESCE(%s, fecha),
            importe = %s,
            estado = %s
            WHERE id = %s
        """, (
            data.get('folio', '').strip(),
            data.get('venta', '').strip(),
            data.get('cliente', '').strip(),
            data.get('fecha') or None,
            float(data.get('importe') or 0),
            data.get('estado', 'Pendiente').strip(),
            ticket_id
        ))

        conn.commit()
        return jsonify({'mensaje': 'Ticket actualizado'})
    except Exception as e:
        if conn and conn.is_connected():
            conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@app.delete('/api/tickets/<int:ticket_id>')
@requiere_admin
def eliminar_ticket(ticket_id):
    conn = None
    cursor = None
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM tickets WHERE id = %s", (ticket_id,))
        conn.commit()
        return jsonify({'mensaje': 'Ticket eliminado'})
    except Exception as e:
        if conn and conn.is_connected():
            conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


# ==========================================
# USUARIOS
# ==========================================

@app.get('/api/usuarios')
@requiere_admin
def listar_usuarios():
    conn = None
    cursor = None
    try:
        conn = get_db()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("""
            SELECT id, nombre, correo, telefono, rol
            FROM usuarios
            ORDER BY id DESC
        """)
        rows = cursor.fetchall()
        return jsonify(rows)
    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@app.post('/api/usuarios')
@requiere_admin
def crear_usuario():
    data = request.get_json() or {}

    nombre = data.get('nombre', '').strip()
    correo = data.get('correo', '').strip()
    password = data.get('password', '').strip()
    telefono = data.get('telefono', '').strip()
    rol = data.get('rol', 'cliente').strip()

    if not nombre or not correo or not password:
        return jsonify({'error': 'Completa los campos obligatorios'}), 400

    if rol not in ['cliente', 'admin']:
        return jsonify({'error': 'Rol no válido'}), 400

    password_hash = generate_password_hash(password)
    conn = None
    cursor = None

    try:
        conn = get_db()
        cursor = conn.cursor()

        cursor.execute("""
            INSERT INTO usuarios (nombre, correo, password, telefono, rol)
            VALUES (%s, %s, %s, %s, %s)
        """, (nombre, correo, password_hash, telefono, rol))

        conn.commit()
        nuevo_id = cursor.lastrowid
        return jsonify({'id': nuevo_id, 'mensaje': 'Usuario registrado'}), 201

    except mysql.connector.IntegrityError:
        return jsonify({'error': 'El correo ya está registrado'}), 400
    except Exception as e:
        if conn and conn.is_connected():
            conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@app.put('/api/usuarios/<int:usuario_id>')
@requiere_admin
def actualizar_usuario(usuario_id):
    data = request.get_json() or {}
    rol = data.get('rol', 'cliente').strip()

    if rol not in ['cliente', 'admin']:
        return jsonify({'error': 'Rol no válido'}), 400

    conn = None
    cursor = None

    try:
        conn = get_db()
        cursor = conn.cursor()

        if data.get('password', '').strip():
            password_hash = generate_password_hash(data['password'].strip())
            cursor.execute("""
                UPDATE usuarios SET
                nombre = %s,
                correo = %s,
                password = %s,
                telefono = %s,
                rol = %s
                WHERE id = %s
            """, (
                data.get('nombre', '').strip(),
                data.get('correo', '').strip(),
                password_hash,
                data.get('telefono', '').strip(),
                rol,
                usuario_id
            ))
        else:
            cursor.execute("""
                UPDATE usuarios SET
                nombre = %s,
                correo = %s,
                telefono = %s,
                rol = %s
                WHERE id = %s
            """, (
                data.get('nombre', '').strip(),
                data.get('correo', '').strip(),
                data.get('telefono', '').strip(),
                rol,
                usuario_id
            ))

        conn.commit()
        return jsonify({'mensaje': 'Usuario actualizado'})

    except mysql.connector.IntegrityError:
        return jsonify({'error': 'El correo ya está registrado'}), 400
    except Exception as e:
        if conn and conn.is_connected():
            conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


@app.delete('/api/usuarios/<int:usuario_id>')
@requiere_admin
def eliminar_usuario(usuario_id):
    conn = None
    cursor = None
    try:
        conn = get_db()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM usuarios WHERE id = %s", (usuario_id,))
        conn.commit()
        return jsonify({'mensaje': 'Usuario eliminado'})
    except Exception as e:
        if conn and conn.is_connected():
            conn.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


# ==========================================
# VENTAS
# ==========================================

@app.route('/api/ventas', methods=['GET'])
@requiere_admin
def listar_ventas():
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor(dictionary=True)

        cursor.execute("""
            SELECT id, folio, cliente, producto,
                   DATE_FORMAT(fecha, '%Y-%m-%d %H:%i:%s') AS fecha,
                   total, metodo_pago
            FROM ventas
            ORDER BY id DESC
        """)
        datos = cursor.fetchall()

        for venta in datos:
            venta['total'] = float(venta['total'])

        return jsonify(datos)
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


@app.route('/api/ventas', methods=['POST'])
@requiere_admin
def crear_venta():
    data = request.get_json() or {}
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor()

        cursor.execute("""
            INSERT INTO ventas
            (folio, cliente, producto, fecha, total, metodo_pago)
            VALUES (%s, %s, %s, COALESCE(%s, NOW()), %s, %s)
        """, (
            data.get('folio'),
            data.get('cliente'),
            data.get('producto'),
            data.get('fecha') or None,
            data.get('total', 0),
            data.get('metodo_pago')
        ))

        conexion.commit()
        nuevo_id = cursor.lastrowid
        return jsonify({'mensaje': 'Venta registrada', 'id': nuevo_id}), 201
    except Exception as e:
        if conexion and conexion.is_connected():
            conexion.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


@app.route('/api/ventas/<int:venta_id>', methods=['PUT'])
@requiere_admin
def actualizar_venta(venta_id):
    data = request.get_json() or {}
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor()

        cursor.execute("""
            UPDATE ventas
            SET folio = %s,
                cliente = %s,
                producto = %s,
                fecha = COALESCE(%s, fecha),
                total = %s,
                metodo_pago = %s
            WHERE id = %s
        """, (
            data.get('folio'),
            data.get('cliente'),
            data.get('producto'),
            data.get('fecha') or None,
            data.get('total', 0),
            data.get('metodo_pago'),
            venta_id
        ))

        conexion.commit()
        return jsonify({'mensaje': 'Venta actualizada'})
    except Exception as e:
        if conexion and conexion.is_connected():
            conexion.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


@app.route('/api/ventas/<int:venta_id>', methods=['DELETE'])
@requiere_admin
def eliminar_venta(venta_id):
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor()
        cursor.execute("DELETE FROM ventas WHERE id = %s", (venta_id,))
        conexion.commit()
        return jsonify({'mensaje': 'Venta eliminada'})
    except Exception as e:
        if conexion and conexion.is_connected():
            conexion.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


# ==========================================
# STOCK
# ==========================================

@app.route('/api/stock', methods=['GET'])
@requiere_admin
def listar_stock():
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor(dictionary=True)

        cursor.execute("""
            SELECT id, codigo, ingrediente, existencia, minimo, unidad, estado
            FROM stock
            ORDER BY id DESC
        """)
        datos = cursor.fetchall()

        for registro in datos:
            registro['existencia'] = float(registro['existencia'])
            registro['minimo'] = float(registro['minimo'])

        return jsonify(datos)
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


@app.route('/api/stock', methods=['POST'])
@requiere_admin
def crear_stock():
    data = request.get_json() or {}
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor()

        cursor.execute("""
            INSERT INTO stock
            (codigo, ingrediente, existencia, minimo, unidad)
            VALUES (%s, %s, %s, %s, %s)
        """, (
            data.get('codigo'),
            data.get('ingrediente'),
            data.get('existencia', 0),
            data.get('minimo', 0),
            data.get('unidad')
        ))

        conexion.commit()
        nuevo_id = cursor.lastrowid
        return jsonify({'mensaje': 'Stock registrado', 'id': nuevo_id}), 201
    except Exception as e:
        if conexion and conexion.is_connected():
            conexion.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


@app.route('/api/stock/<int:stock_id>', methods=['PUT'])
@requiere_admin
def actualizar_stock(stock_id):
    data = request.get_json() or {}
    conexion = None
    cursor = None

    try:
        conexion = get_db()
        cursor = conexion.cursor(dictionary=True)

        cursor.execute("""
            SELECT ingrediente_id, unidad
            FROM stock
            WHERE id = %s
            FOR UPDATE
        """, (stock_id,))
        registro = cursor.fetchone()

        if registro is None:
            return jsonify({'error': 'Registro de stock no encontrado'}), 404

        ingrediente_id = registro['ingrediente_id']
        if ingrediente_id is None:
            return jsonify({'error': 'El stock no tiene un ingrediente relacionado'}), 400

        codigo = data.get('codigo', '').strip()
        ingrediente = data.get('ingrediente', '').strip()
        existencia = data.get('existencia', 0)
        minimo = data.get('minimo', 0)
        unidad = data.get('unidad', '').strip()

        try:
            existencia = Decimal(str(existencia))
            minimo = Decimal(str(minimo))
            if not existencia.is_finite() or not minimo.is_finite() or existencia < 0 or minimo < 0:
                raise ValueError()
        except (InvalidOperation, ValueError):
            return jsonify({'error': 'Ingresa cantidades válidas'}), 400

        if unidad != registro['unidad']:
            return jsonify({
                'error': 'No puedes cambiar la unidad sin convertir las cantidades de las recetas.'
            }), 400

        cursor.execute("""
            UPDATE stock SET
                codigo = %s,
                ingrediente = %s,
                existencia = %s,
                minimo = %s,
                unidad = %s
            WHERE id = %s
        """, (codigo, ingrediente, existencia, minimo, unidad, stock_id))

        cursor.execute("""
            UPDATE ingredientes SET
                ingrediente = %s,
                cantidad = %s,
                unidad = %s
            WHERE id = %s
        """, (ingrediente, existencia, unidad, ingrediente_id))

        conexion.commit()
        return jsonify({'mensaje': 'Stock e ingrediente actualizados correctamente'})

    except Exception as error:
        if conexion and conexion.is_connected():
            conexion.rollback()
        return jsonify({'error': str(error)}), 500

    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


@app.route('/api/stock/<int:stock_id>', methods=['DELETE'])
@requiere_admin
def eliminar_stock(stock_id):
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor()
        cursor.execute("DELETE FROM stock WHERE id = %s", (stock_id,))
        conexion.commit()
        return jsonify({'mensaje': 'Registro de stock eliminado'})
    except Exception as e:
        if conexion and conexion.is_connected():
            conexion.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


# ==========================================
# PROVEEDORES
# ==========================================

@app.route('/api/proveedores', methods=['GET'])
@requiere_admin
def listar_proveedores():
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor(dictionary=True)

        cursor.execute("""
            SELECT id, codigo, proveedor, contacto, telefono, producto, estado
            FROM proveedores
            ORDER BY id DESC
        """)
        datos = cursor.fetchall()
        return jsonify(datos)
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


@app.route('/api/proveedores', methods=['POST'])
@requiere_admin
def crear_proveedor():
    datos = request.get_json() or {}
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor()

        cursor.execute("""
            INSERT INTO proveedores
            (codigo, proveedor, contacto, telefono, producto, estado)
            VALUES (%s, %s, %s, %s, %s, %s)
        """, (
            datos['codigo'],
            datos['proveedor'],
            datos['contacto'],
            datos.get('telefono', ''),
            datos.get('producto', ''),
            datos.get('estado', 'Activo')
        ))

        conexion.commit()
        nuevo_id = cursor.lastrowid
        return jsonify({'mensaje': 'Proveedor registrado correctamente', 'id': nuevo_id}), 201
    except Exception as e:
        if conexion and conexion.is_connected():
            conexion.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


@app.route('/api/proveedores/<int:proveedor_id>', methods=['PUT'])
@requiere_admin
def actualizar_proveedor(proveedor_id):
    datos = request.get_json() or {}
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor()

        cursor.execute("""
            UPDATE proveedores
            SET codigo = %s,
                proveedor = %s,
                contacto = %s,
                telefono = %s,
                producto = %s,
                estado = %s
            WHERE id = %s
        """, (
            datos['codigo'],
            datos['proveedor'],
            datos['contacto'],
            datos.get('telefono', ''),
            datos.get('producto', ''),
            datos.get('estado', 'Activo'),
            proveedor_id
        ))

        conexion.commit()
        return jsonify({'mensaje': 'Proveedor actualizado correctamente'})
    except Exception as e:
        if conexion and conexion.is_connected():
            conexion.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


@app.route('/api/proveedores/<int:proveedor_id>', methods=['DELETE'])
@requiere_admin
def eliminar_proveedor(proveedor_id):
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor()
        cursor.execute("DELETE FROM proveedores WHERE id = %s", (proveedor_id,))
        conexion.commit()
        return jsonify({'mensaje': 'Proveedor eliminado correctamente'})
    except Exception as e:
        if conexion and conexion.is_connected():
            conexion.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


# ==========================================
# ENTREGAS
# ==========================================

@app.route('/api/entregas', methods=['GET'])
@requiere_admin
def listar_entregas():
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor(dictionary=True)

        cursor.execute("""
            SELECT id, pedido, cliente, modalidad, fecha, direccion, estado
            FROM entregas
            ORDER BY id DESC
        """)
        datos = cursor.fetchall()

        for entrega in datos:
            entrega['fecha'] = entrega['fecha'].strftime('%Y-%m-%d')

        return jsonify(datos)
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


@app.route('/api/entregas', methods=['POST'])
@requiere_admin
def crear_entrega():
    datos = request.get_json() or {}
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor()

        cursor.execute("""
            INSERT INTO entregas
            (pedido, cliente, modalidad, fecha, direccion, estado)
            VALUES (%s, %s, %s, %s, %s, %s)
        """, (
            datos['pedido'],
            datos['cliente'],
            datos['modalidad'],
            datos['fecha'],
            datos.get('direccion', ''),
            datos.get('estado', 'Programada')
        ))

        conexion.commit()
        nuevo_id = cursor.lastrowid
        return jsonify({'mensaje': 'Entrega registrada correctamente', 'id': nuevo_id}), 201
    except Exception as e:
        if conexion and conexion.is_connected():
            conexion.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


@app.route('/api/entregas/<int:entrega_id>', methods=['PUT'])
@requiere_admin
def actualizar_entrega(entrega_id):
    datos = request.get_json() or {}
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor()

        cursor.execute("""
            UPDATE entregas
            SET pedido = %s,
                cliente = %s,
                modalidad = %s,
                fecha = %s,
                direccion = %s,
                estado = %s
            WHERE id = %s
        """, (
            datos['pedido'],
            datos['cliente'],
            datos['modalidad'],
            datos['fecha'],
            datos.get('direccion', ''),
            datos.get('estado', 'Programada'),
            entrega_id
        ))

        conexion.commit()
        return jsonify({'mensaje': 'Entrega actualizada correctamente'})
    except Exception as e:
        if conexion and conexion.is_connected():
            conexion.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


@app.route('/api/entregas/<int:entrega_id>', methods=['DELETE'])
@requiere_admin
def eliminar_entrega(entrega_id):
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor()
        cursor.execute("DELETE FROM entregas WHERE id = %s", (entrega_id,))
        conexion.commit()
        return jsonify({'mensaje': 'Entrega eliminada correctamente'})
    except Exception as e:
        if conexion and conexion.is_connected():
            conexion.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


# ==========================================
# VENDEDORES
# ==========================================

@app.route('/api/vendedores', methods=['GET'])
@requiere_admin
def listar_vendedores():
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor(dictionary=True)

        cursor.execute("""
            SELECT id, codigo, vendedor, telefono, correo,
                   zona, comision, estado
            FROM vendedores
            ORDER BY id DESC
        """)
        datos = cursor.fetchall()
        return jsonify(datos)
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


@app.route('/api/vendedores', methods=['POST'])
@requiere_admin
def crear_vendedor():
    datos = request.get_json() or {}
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor()

        cursor.execute("""
            INSERT INTO vendedores
            (codigo, vendedor, telefono, correo, zona, comision, estado)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
        """, (
            datos['codigo'],
            datos['vendedor'],
            datos.get('telefono', ''),
            datos.get('correo', ''),
            datos.get('zona', ''),
            datos.get('comision', 0),
            datos.get('estado', 'Activo')
        ))

        conexion.commit()
        nuevo_id = cursor.lastrowid
        return jsonify({'mensaje': 'Vendedor registrado correctamente', 'id': nuevo_id}), 201
    except Exception as e:
        if conexion and conexion.is_connected():
            conexion.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


@app.route('/api/vendedores/<int:vendedor_id>', methods=['PUT'])
@requiere_admin
def actualizar_vendedor(vendedor_id):
    datos = request.get_json() or {}
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor()

        cursor.execute("""
            UPDATE vendedores
            SET codigo = %s,
                vendedor = %s,
                telefono = %s,
                correo = %s,
                zona = %s,
                comision = %s,
                estado = %s
            WHERE id = %s
        """, (
            datos['codigo'],
            datos['vendedor'],
            datos.get('telefono', ''),
            datos.get('correo', ''),
            datos.get('zona', ''),
            datos.get('comision', 0),
            datos.get('estado', 'Activo'),
            vendedor_id
        ))

        conexion.commit()
        return jsonify({'mensaje': 'Vendedor actualizado correctamente'})
    except Exception as e:
        if conexion and conexion.is_connected():
            conexion.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


@app.route('/api/vendedores/<int:vendedor_id>', methods=['DELETE'])
@requiere_admin
def eliminar_vendedor(vendedor_id):
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor()
        cursor.execute("DELETE FROM vendedores WHERE id = %s", (vendedor_id,))
        conexion.commit()
        return jsonify({'mensaje': 'Vendedor eliminado correctamente'})
    except Exception as e:
        if conexion and conexion.is_connected():
            conexion.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


# ==========================================
# MAYOREO
# ==========================================

@app.route('/api/mayoreo', methods=['GET'])
@requiere_admin
def listar_mayoreo():
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor(dictionary=True)

        cursor.execute("""
            SELECT id, codigo, tipo_cliente, compra_minima,
                   descuento, vigencia, estado
            FROM mayoreo
            ORDER BY id DESC
        """)
        registros = cursor.fetchall()

        for registro in registros:
            registro['vigencia'] = registro['vigencia'].strftime('%Y-%m-%d')

        return jsonify(registros)
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


@app.route('/api/mayoreo', methods=['POST'])
@requiere_admin
def crear_mayoreo():
    datos = request.get_json() or {}
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor()

        cursor.execute("""
            INSERT INTO mayoreo
            (codigo, tipo_cliente, compra_minima, descuento, vigencia, estado)
            VALUES (%s, %s, %s, %s, %s, %s)
        """, (
            datos['codigo'],
            datos['tipo_cliente'],
            datos['compra_minima'],
            datos['descuento'],
            datos['vigencia'],
            datos.get('estado', 'Activo')
        ))

        conexion.commit()
        nuevo_id = cursor.lastrowid
        return jsonify({'mensaje': 'Registro creado', 'id': nuevo_id}), 201
    except Exception as e:
        if conexion and conexion.is_connected():
            conexion.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


@app.route('/api/mayoreo/<int:mayoreo_id>', methods=['PUT'])
@requiere_admin
def actualizar_mayoreo(mayoreo_id):
    datos = request.get_json() or {}
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor()

        cursor.execute("""
            UPDATE mayoreo
            SET codigo = %s,
                tipo_cliente = %s,
                compra_minima = %s,
                descuento = %s,
                vigencia = %s,
                estado = %s
            WHERE id = %s
        """, (
            datos['codigo'],
            datos['tipo_cliente'],
            datos['compra_minima'],
            datos['descuento'],
            datos['vigencia'],
            datos['estado'],
            mayoreo_id
        ))

        conexion.commit()
        return jsonify({'mensaje': 'Registro actualizado'})
    except Exception as e:
        if conexion and conexion.is_connected():
            conexion.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


@app.route('/api/mayoreo/<int:mayoreo_id>', methods=['DELETE'])
@requiere_admin
def eliminar_mayoreo(mayoreo_id):
    conexion = None
    cursor = None
    try:
        conexion = get_db()
        cursor = conexion.cursor()
        cursor.execute("DELETE FROM mayoreo WHERE id = %s", (mayoreo_id,))
        conexion.commit()
        return jsonify({'mensaje': 'Registro eliminado'})
    except Exception as e:
        if conexion and conexion.is_connected():
            conexion.rollback()
        return jsonify({'error': str(e)}), 500
    finally:
        if cursor:
            cursor.close()
        if conexion and conexion.is_connected():
            conexion.close()


# ==========================================
# REPOSICIÓN DE INGREDIENTES
# ==========================================

@app.post('/api/stock/reposicion')
@requiere_admin
def reponer_stock():
    data = request.get_json() or {}

    ingrediente_id = data.get('ingrediente_id')
    motivo = data.get('motivo', 'Compra de ingredientes')

    try:
        cantidad = Decimal(str(data.get('cantidad', 0)))
        if not cantidad.is_finite() or cantidad <= 0:
            raise ValueError()
        if cantidad != cantidad.quantize(Decimal('0.0001')):
            raise ValueError()
    except (InvalidOperation, ValueError):
        return jsonify({'error': 'Ingresa una cantidad válida y mayor a cero'}), 400

    if not ingrediente_id:
        return jsonify({'error': 'Selecciona un ingrediente'}), 400

    conn = None
    cursor = None

    try:
        conn = get_db()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("SELECT id FROM ingredientes WHERE id = %s FOR UPDATE", (ingrediente_id,))
        if cursor.fetchone() is None:
            return jsonify({'error': 'Ingrediente no encontrado'}), 404

        cursor.execute(
            "SELECT id, ingrediente, existencia, unidad FROM stock WHERE ingrediente_id = %s FOR UPDATE",
            (ingrediente_id,)
        )
        registro = cursor.fetchone()

        if registro is None:
            return jsonify({'error': 'Ingrediente no encontrado en stock'}), 404

        existencia_anterior = Decimal(str(registro['existencia']))
        existencia_nueva = existencia_anterior + cantidad

        cursor.execute(
            "UPDATE stock SET existencia = %s WHERE ingrediente_id = %s",
            (existencia_nueva, ingrediente_id)
        )
        cursor.execute(
            "UPDATE ingredientes SET cantidad = %s WHERE id = %s",
            (existencia_nueva, ingrediente_id)
        )
        cursor.execute("""
            INSERT INTO movimientos_stock (
                ingrediente_id, tipo, cantidad,
                existencia_anterior, existencia_nueva, motivo
            ) VALUES (%s, %s, %s, %s, %s, %s)
        """, (ingrediente_id, 'Entrada', cantidad, existencia_anterior, existencia_nueva, motivo))

        conn.commit()

        return jsonify({
            'mensaje': 'Reposición registrada correctamente',
            'ingrediente': registro['ingrediente'],
            'unidad': registro['unidad'],
            'cantidad_agregada': float(cantidad),
            'existencia_anterior': float(existencia_anterior),
            'existencia_nueva': float(existencia_nueva)
        }), 200

    except Exception as error:
        if conn and conn.is_connected():
            conn.rollback()
        return jsonify({'error': str(error)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()


# ==========================================
# ALERTAS DE INVENTARIO
# ==========================================

@app.get('/api/alertas-stock')
@requiere_admin
def alertas_stock():
    conn = None
    cursor = None

    try:
        conn = get_db()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("""
            SELECT
                i.id AS ingrediente_id,
                i.ingrediente,
                i.unidad,
                SUM(r.cantidad * pd.cantidad) AS requerido,
                COALESCE(s.existencia, 0) AS disponible,
                GREATEST(
                    SUM(r.cantidad * pd.cantidad) - COALESCE(s.existencia, 0),
                    0
                ) AS faltante
            FROM pedidos p
            INNER JOIN pedido_detalles pd ON pd.pedido_id = p.id
            INNER JOIN recetas r ON r.producto_id = pd.producto_id
            INNER JOIN ingredientes i ON i.id = r.ingrediente_id
            LEFT JOIN stock s ON s.ingrediente_id = i.id
            WHERE p.estado = 'Pendiente'
            GROUP BY i.id, i.ingrediente, i.unidad, s.existencia
            HAVING faltante > 0
            ORDER BY i.ingrediente ASC
        """)

        alertas = cursor.fetchall()

        for alerta in alertas:
            alerta['requerido'] = float(alerta['requerido'])
            alerta['disponible'] = float(alerta['disponible'])
            alerta['faltante'] = float(alerta['faltante'])
            alerta['mensaje'] = (
                f"Necesitas comprar {alerta['faltante']} {alerta['unidad']} de {alerta['ingrediente']}"
            )

        return jsonify(alertas)

    except Exception as error:
        return jsonify({'error': str(error)}), 500

    finally:
        if cursor:
            cursor.close()
        if conn and conn.is_connected():
            conn.close()

  # ==========================================
# RECETAS - CONSULTAR RECETARIO
# ==========================================

@app.get('/api/recetas')
@requiere_admin
def listar_recetas():
    conn = None
    cursor = None

    try:
        conn = get_db()
        cursor = conn.cursor(dictionary=True)

        cursor.execute("""
            SELECT
                p.id AS producto_id,
                p.codigo,
                p.nombre AS pastel,
                p.imagen,
                p.activo,
                r.id AS receta_id,
                i.id AS ingrediente_id,
                i.ingrediente,
                i.unidad,
                r.cantidad,
                i.costo_unitario
            FROM productos p
            LEFT JOIN recetas r
                ON r.producto_id = p.id
            LEFT JOIN ingredientes i
                ON i.id = r.ingrediente_id
            ORDER BY p.id, i.ingrediente
        """)

        filas = cursor.fetchall()
        recetas = {}

        for fila in filas:
            producto_id = fila['producto_id']

            if producto_id not in recetas:
                recetas[producto_id] = {
                    'producto_id': producto_id,
                    'codigo': fila['codigo'],
                    'pastel': fila['pastel'],
                    'imagen': fila['imagen'],
                    'activo': fila['activo'],
                    'ingredientes': [],
                    'total_ingredientes': 0,
                    'costo_produccion': 0,
                    'tiene_receta': False
                }

            if fila['receta_id'] is not None:
                cantidad = float(fila['cantidad'])
                costo_unitario = float(
                    fila['costo_unitario'] or 0
                )

                costo = cantidad * costo_unitario

                recetas[producto_id]['ingredientes'].append({
                    'receta_id': fila['receta_id'],
                    'ingrediente_id': fila['ingrediente_id'],
                    'ingrediente': fila['ingrediente'],
                    'unidad': fila['unidad'],
                    'cantidad': cantidad,
                    'costo_unitario': costo_unitario,
                    'costo': round(costo, 2)
                })

                recetas[producto_id]['total_ingredientes'] += 1
                recetas[producto_id]['costo_produccion'] += costo
                recetas[producto_id]['tiene_receta'] = True

        for receta in recetas.values():
            receta['costo_produccion'] = round(
                receta['costo_produccion'], 2
            )

        return jsonify(list(recetas.values())), 200

    except Exception as e:
        print('Error al consultar recetas:', e)

        return jsonify({
            'error': 'No se pudieron consultar las recetas'
        }), 500

    finally:
        if cursor:
            cursor.close()

        if conn and conn.is_connected():
            conn.close()

  # ==========================================
# RECETAS - CREAR Y ACTUALIZAR
# ==========================================

@app.put('/api/recetas/<int:producto_id>')
@requiere_admin
def guardar_receta(producto_id):

    data = request.get_json(silent=True) or {}
    ingredientes = data.get('ingredientes', [])

    if not isinstance(ingredientes, list) or not ingredientes:
        return jsonify({
            'error': 'La receta debe tener al menos un ingrediente'
        }), 400

    conn = None
    cursor = None

    try:
        conn = get_db()
        conn.start_transaction()
        cursor = conn.cursor(dictionary=True)

        # VALIDAR PRODUCTO
        cursor.execute("""
            SELECT id FROM productos
            WHERE id = %s
            FOR UPDATE
        """, (producto_id,))

        if not cursor.fetchone():
            return jsonify({
                'error': 'Producto no encontrado'
            }), 404

        ingredientes_validados = []
        ids_registrados = set()

        # VALIDAR INGREDIENTES
        for item in ingredientes:

            try:
                ingrediente_id = int(item['ingrediente_id'])
                cantidad = Decimal(str(item['cantidad']))

                if (
                    not cantidad.is_finite()
                    or cantidad <= 0
                    or cantidad > Decimal('99999999.9999')
                    or cantidad != cantidad.quantize(Decimal('0.0001'))
                ):
                    raise ValueError()

            except Exception:
                return jsonify({
                    'error': 'Ingrediente o cantidad no válida'
                }), 400

            if ingrediente_id in ids_registrados:
                return jsonify({
                    'error': 'No puedes repetir ingredientes'
                }), 400

            cursor.execute("""
                SELECT id FROM ingredientes
                WHERE id = %s
            """, (ingrediente_id,))

            if not cursor.fetchone():
                return jsonify({
                    'error': 'Uno de los ingredientes no existe'
                }), 404

            ids_registrados.add(ingrediente_id)

            ingredientes_validados.append((
                producto_id,
                ingrediente_id,
                cantidad
            ))

        # PROTEGER PEDIDOS PENDIENTES
        cursor.execute("""
            SELECT COUNT(*) AS total
            FROM pedido_detalles pd
            INNER JOIN pedidos p
                ON p.id = pd.pedido_id
            WHERE pd.producto_id = %s
                AND p.estado = 'Pendiente'
        """, (producto_id,))

        if cursor.fetchone()['total'] > 0:
            return jsonify({
                'error': 'No puedes modificar la receta mientras existan pedidos pendientes de este pastel'
            }), 409

        # ELIMINAR RECETA ANTERIOR
        cursor.execute("""
            DELETE FROM recetas
            WHERE producto_id = %s
        """, (producto_id,))

        # GUARDAR RECETA ACTUALIZADA
        cursor.executemany("""
            INSERT INTO recetas (
                producto_id,
                ingrediente_id,
                cantidad
            )
            VALUES (%s, %s, %s)
        """, ingredientes_validados)

        conn.commit()

        return jsonify({
            'mensaje': 'Receta guardada correctamente',
            'producto_id': producto_id,
            'total_ingredientes': len(ingredientes_validados)
        }), 200

    except Exception as e:

        if conn and conn.is_connected():
            conn.rollback()

        print('Error al guardar receta:', e)

        return jsonify({
            'error': 'No se pudo guardar la receta'
        }), 500

    finally:

        if conn and conn.is_connected():
            if conn.in_transaction:
                conn.rollback()

        if cursor:
            cursor.close()

        if conn and conn.is_connected():
            conn.close()


# ==========================================
# INICIAR SERVIDOR
# ==========================================

if __name__ == '__main__':
    app.run(
        host='0.0.0.0',
        port=5000,
        debug=False
    )
