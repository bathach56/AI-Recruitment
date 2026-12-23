"""Recreate presentation figures from saved measurements, without re-training."""
import json
from pathlib import Path

from matplotlib.backends.backend_agg import FigureCanvasAgg
from matplotlib.figure import Figure
from matplotlib.ticker import PercentFormatter

INK = '#142b45'
TEAL = '#00786b'
BLUE = '#225cc3'
MUTED = '#475f76'


def plot_run(output):
    output = Path(output)
    history = json.loads((output / 'training_history.json').read_text(encoding='utf-8'))
    report = json.loads((output / 'evaluation.json').read_text(encoding='utf-8'))
    plot_curves(output, history, report['provenance'], report['best_epoch'], report)


def plot_curves(output, history, config, best, report=None):
    epochs = [row['epoch'] for row in history]
    sizes = {k: sum(v.values()) for k, v in config['split_label_counts'].items()}
    source = 'DỮ LIỆU MÔ PHỎNG' if config['synthetic_smoke'] else 'CV – JD   /   3 MỨC PHÙ HỢP'
    subtitle = f"Train {sizes['train']}   •   Validation {sizes['validation']}   •   Test {sizes['test']} cặp"

    def canvas(title, columns):
        fig = Figure(figsize=(12, 6.75), dpi=160)
        FigureCanvasAgg(fig)
        fig.text(.07, .93, 'SBERT     /     ' + source, color=TEAL, weight='bold', size=11)
        fig.text(.07, .84, title, color=INK, weight='bold', size=22)
        fig.text(.07, .78, subtitle, color=MUTED, size=12)
        fig.subplots_adjust(left=.09, right=.96, top=.65, bottom=.21, wspace=.34)
        return fig, fig.subplots(1, columns, squeeze=False)[0]

    def save(fig, filename, note):
        fig.text(.07, .05, note, size=11, color=MUTED)
        fig.savefig(output / filename, facecolor='white')
        fig.clear()

    def curves(filename, title, metrics):
        fig, axes = canvas(title, len(metrics))
        for ax, (metric, label) in zip(axes, metrics):
            ax.set_title(label, color=INK, loc='left', size=13, weight='bold', pad=14)
            ax.spines[:].set_visible(False)
            ax.set_axisbelow(True)
            ax.grid(axis='y', color='#dbe3ed')
            ax.tick_params(colors=MUTED, length=0, pad=8, labelsize=11)
            ax.axvline(best, color='#8998aa', lw=1.4, ls='--')
            for split, color, marker in [('train', BLUE, 'o'), ('validation', TEAL, 's')]:
                values = [row[split + '_' + metric] for row in history]
                ax.plot(epochs, values, marker=marker, lw=2.6, ms=7, color=color, label=split.title())
            ax.set_xticks(epochs[::max(1, (len(epochs) + 9) // 10)])
            ax.set_xlabel('Epoch', color=MUTED, labelpad=9)
            if metric != 'loss':
                ax.set_ylim(-.025, 1.025)
                ax.yaxis.set_major_formatter(PercentFormatter(1, decimals=0))
            else:
                ax.set_ylim(bottom=0)
        fig.legend(*axes[0].get_legend_handles_labels(), ncol=2, loc='upper right',
                   bbox_to_anchor=(.97, .75), frameon=False, fontsize=11)
        stop = 'Đang huấn luyện'
        if report:
            stop = 'Dừng sớm' if report['early_stopped'] else 'Đạt số epoch tối đa'
        save(fig, filename, f"Đường đứt nét đánh dấu epoch {best} có Macro F1 validation cao nhất.  {stop} ở epoch {epochs[-1]}.")

    curves('loss_curve.png', 'Sai số trên tập huấn luyện và tập xác thực', [('loss', 'MSE  ↓')])
    curves('f1_curve.png', 'Macro F1 qua từng epoch', [('f1_macro', 'Macro F1  ↑')])
    curves('precision_recall_curve.png', 'Precision và Recall qua từng epoch',
           [('precision_macro', 'Macro Precision'), ('recall_macro', 'Macro Recall')])
    if not report:
        return
    fig, axes = canvas('Ma trận nhầm lẫn trên tập kiểm tra', 2)
    labels = ['No Fit', 'Potential Fit', 'Good Fit']
    maximum = max(max(row) for k in ('baseline', 'candidate') for row in report[k]['confusion_matrix'])
    for ax, key, label in zip(axes, ('baseline', 'candidate'), ('SBERT gốc', f'SBERT tinh chỉnh · epoch {best}')):
        matrix = report[key]['confusion_matrix']
        ax.set_title(f"{label}   /   F1 {report[key]['f1_macro']:.2%}", color=INK, size=12, pad=14)
        ax.imshow(matrix, cmap='Blues', vmin=0, vmax=maximum)
        ax.set_xticks(range(3), labels)
        ax.set_yticks(range(3), labels)
        ax.spines[:].set_visible(False)
        ax.tick_params(colors=MUTED, length=0, pad=6)
        for i, row in enumerate(matrix):
            for j, count in enumerate(row):
                ax.text(j, i, str(count), ha='center', va='center', fontsize=15, weight='bold',
                        color='white' if count > .55 * maximum else INK)
    save(fig, 'confusion_matrix.png', 'Hàng là nhãn thực tế, cột là dự đoán. Mỗi ô ghi số cặp CV–JD. F1 được tính trung bình macro.')


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('run', type=Path)
    plot_run(parser.parse_args().run)
