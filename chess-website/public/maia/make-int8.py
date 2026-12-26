"""Make maia3-23m-int8.onnx from maia3-23m-fp16.onnx (https://github.com/Lorenchess/maia3-uci).

Needs: pip install onnx onnxruntime numpy
Run:   python make-int8.py maia3-23m-fp16.onnx maia3-23m-int8.onnx
"""
import sys
import tempfile
from pathlib import Path

import numpy as np
import onnx
from onnx import numpy_helper
from onnxruntime.quantization import QuantType, quantize_dynamic

source, target = sys.argv[1:3]
model = onnx.load(source)
graph = model.graph
weights = {w.name: w for w in graph.initializer}
nodes = []
for node in graph.node:   # widen the half precision weights again
    old = weights.get(node.input[0]) if node.op_type == "Cast" else None
    if old is not None and old.data_type == onnx.TensorProto.FLOAT16:
        wide = numpy_helper.to_array(old).astype(np.float32)
        graph.initializer.append(numpy_helper.from_array(wide, node.output[0]))
        graph.initializer.remove(old)
    else:
        nodes.append(node)
del graph.node[:]
graph.node.extend(nodes)
with tempfile.TemporaryDirectory() as folder:
    full = Path(folder) / "full.onnx"
    onnx.save(model, str(full))
    quantize_dynamic(str(full), target, weight_type=QuantType.QInt8, per_channel=True,
                     op_types_to_quantize=["MatMul", "Gemm"])
