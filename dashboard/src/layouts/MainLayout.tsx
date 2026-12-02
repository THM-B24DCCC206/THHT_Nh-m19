import {
  ApiOutlined,
  ExperimentOutlined,
  FileTextOutlined,
  HomeOutlined,
  PartitionOutlined,
  SendOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { Badge, Breadcrumb, Layout, Menu, Space, Typography } from "antd";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { APP_NAME } from "../constants/config";
import { API_URLS } from "../constants/config";
import { StatusTag } from "../components/StatusTag";
import { useHealth } from "../contexts/HealthContext";

const { Header, Content, Sider } = Layout;

const navigation = [
  { key: "/overview", icon: <HomeOutlined />, label: "Tổng quan" },
  { key: "/producer", icon: <SendOutlined />, label: "Event Producer" },
  { key: "/services", icon: <ApiOutlined />, label: "Dịch vụ đích" },
  { key: "/logs", icon: <FileTextOutlined />, label: "Audit Logs" },
  { key: "/dlq", icon: <WarningOutlined />, label: "Dead-Letter Queue" },
  {
    key: "/routing-rules",
    icon: <PartitionOutlined />,
    label: "Luật định tuyến",
  },
  { key: "/test-lab", icon: <ExperimentOutlined />, label: "Test Lab" },
];

export function MainLayout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const current = navigation.find((item) => pathname.startsWith(item.key));
  const { health, error } = useHealth();

  return (
    <Layout className="app-shell">
      <Sider breakpoint="lg" collapsedWidth="0" className="app-sider">
        <div className="brand">UIH</div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[current?.key ?? ""]}
          items={navigation}
          onClick={({ key }) => navigate(key)}
        />
      </Sider>
      <Layout>
        <Header className="app-header">
          <Typography.Title level={4}>{APP_NAME}</Typography.Title>
          <Space className="header-status" wrap>
            <Typography.Text code>{API_URLS.middleware}</Typography.Text>
            <StatusTag
              value={health ? "ONLINE" : error ? "OFFLINE" : "UNVERIFIED"}
            />
            <Link to="/dlq?status=PENDING">
              <Badge count={health?.summary.pending_dlq ?? 0} showZero>
                <span className="pending-link">Pending DLQ</span>
              </Badge>
            </Link>
          </Space>
        </Header>
        <Content className="app-content">
          <Breadcrumb
            items={[
              { title: <Link to="/overview">Trang chủ</Link> },
              ...(current ? [{ title: current.label }] : []),
            ]}
          />
          <main className="page-content">
            <Outlet />
          </main>
        </Content>
      </Layout>
    </Layout>
  );
}
